import type { Logger } from '../../../shared/logging/logger.js';
import type {
  AIGenerateInput,
  AIGenerateResult,
  AIMessage,
  AIProvider,
  ToolCallRequest,
} from '../domain/ai-provider.js';
import { AIIntegrationError, AIUnavailableError } from '../domain/ai-errors.js';

export interface OpenAIProviderOptions {
  apiKey: string;
  /** Modelo de la Responses API, ej "gpt-4.1-mini". */
  model: string;
  /** Timeout por intento, en ms. */
  timeoutMs: number;
  /** Reintentos adicionales ante fallos transitorios. */
  maxRetries: number;
  /** Base del backoff exponencial en ms (default 500; bajar en tests). */
  retryBaseDelayMs?: number;
  logger: Logger;
  /** Inyectable para tests; default: fetch global de Node. */
  fetchFn?: typeof fetch;
  baseUrl?: string;
}

/** Items del array `input` de la Responses API. */
type ResponsesInputItem =
  | { role: 'user' | 'assistant'; content: string }
  | { type: 'function_call'; call_id: string; name: string; arguments: string }
  | { type: 'function_call_output'; call_id: string; output: string };

interface ResponsesOutputItem {
  type: string;
  content?: Array<{ type: string; text?: string }>;
  call_id?: string;
  name?: string;
  arguments?: string;
}

interface ResponsesBody {
  output?: ResponsesOutputItem[];
  error?: { message?: string } | null;
}

/** Marca interna de intento reintentable. No sale de este archivo. */
class RetryableOpenAIError extends Error {}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function toInputItem(message: AIMessage): ResponsesInputItem {
  switch (message.role) {
    case 'user':
    case 'assistant':
      return { role: message.role, content: message.content };
    case 'tool_call':
      return {
        type: 'function_call',
        call_id: message.id,
        name: message.name,
        arguments: message.arguments,
      };
    case 'tool_result':
      return { type: 'function_call_output', call_id: message.callId, output: message.content };
  }
}

/**
 * AIProvider sobre la OpenAI Responses API (POST /v1/responses).
 * Mismo patrón de resiliencia que ShopifyGraphqlClient: timeout por
 * intento, reintentos exponenciales con jitter ante 429/5xx/red/timeout,
 * y errores permanentes (401, petición inválida) sin reintentos.
 * `store: false` — el hilo vive en NUESTRA base de datos, no en OpenAI.
 */
export class OpenAIProvider implements AIProvider {
  private readonly endpoint: string;
  private readonly fetchFn: typeof fetch;
  private readonly retryBaseDelayMs: number;
  private readonly logger: Logger;

  constructor(private readonly options: OpenAIProviderOptions) {
    this.endpoint = `${options.baseUrl ?? 'https://api.openai.com'}/v1/responses`;
    this.fetchFn = options.fetchFn ?? fetch;
    this.retryBaseDelayMs = options.retryBaseDelayMs ?? 500;
    this.logger = options.logger.child({ module: 'ai', component: 'OpenAIProvider' });
  }

  async generate(input: AIGenerateInput): Promise<AIGenerateResult> {
    const attempts = this.options.maxRetries + 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= attempts; attempt++) {
      if (attempt > 1) {
        const delayMs = Math.round(this.retryBaseDelayMs * 2 ** (attempt - 2) * (1 + Math.random()));
        this.logger.warn(
          { attempt, of: attempts, delayMs, reason: messageOf(lastError) },
          'Reintentando petición a OpenAI',
        );
        await sleep(delayMs);
      }

      try {
        return await this.attempt(input);
      } catch (error) {
        if (!(error instanceof RetryableOpenAIError)) {
          throw error;
        }
        lastError = error;
      }
    }

    this.logger.error(
      { attempts, reason: messageOf(lastError) },
      'OpenAI no disponible: reintentos agotados',
    );
    throw new AIUnavailableError(
      `OpenAI no respondió tras ${attempts} intento(s): ${messageOf(lastError)}`,
    );
  }

  private async attempt(input: AIGenerateInput): Promise<AIGenerateResult> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchFn(this.endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.options.apiKey}`,
        },
        body: JSON.stringify({
          model: this.options.model,
          instructions: input.system,
          input: input.messages.map(toInputItem),
          ...(input.tools &&
            input.tools.length > 0 && {
              tools: input.tools.map((tool) => ({
                type: 'function',
                name: tool.name,
                description: tool.description,
                parameters: tool.parameters,
              })),
              tool_choice: 'auto',
            }),
          store: false,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (isAbortError(error)) {
        throw new RetryableOpenAIError(`timeout de ${this.options.timeoutMs}ms superado`);
      }
      throw new RetryableOpenAIError(`fallo de red: ${messageOf(error)}`);
    } finally {
      clearTimeout(timer);
    }

    if (response.status === 429 || response.status >= 500) {
      throw new RetryableOpenAIError(`OpenAI respondió HTTP ${response.status}`);
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      throw new AIIntegrationError(
        `OpenAI respondió HTTP ${response.status} — revisar OPENAI_API_KEY/modelo. ${detail.slice(0, 300)}`,
      );
    }

    let body: ResponsesBody;
    try {
      body = (await response.json()) as ResponsesBody;
    } catch (error) {
      throw new RetryableOpenAIError(`respuesta no es JSON válido: ${messageOf(error)}`);
    }

    if (body.error) {
      throw new AIIntegrationError(`Error de OpenAI: ${body.error.message ?? 'desconocido'}`);
    }

    return this.parseOutput(body.output ?? []);
  }

  private parseOutput(output: ResponsesOutputItem[]): AIGenerateResult {
    const textParts: string[] = [];
    const toolCalls: ToolCallRequest[] = [];

    for (const item of output) {
      if (item.type === 'message' && item.content) {
        for (const part of item.content) {
          if (part.type === 'output_text' && part.text) {
            textParts.push(part.text);
          }
        }
      }
      if (item.type === 'function_call' && item.call_id && item.name) {
        toolCalls.push({ id: item.call_id, name: item.name, arguments: item.arguments ?? '{}' });
      }
    }

    return { text: textParts.length > 0 ? textParts.join('\n') : null, toolCalls };
  }
}
