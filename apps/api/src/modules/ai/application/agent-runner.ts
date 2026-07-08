import type { Logger } from '../../../shared/logging/logger.js';
import type {
  AIGenerateResult,
  AIMessage,
  AIProvider,
  ToolCallRequest,
} from '../domain/ai-provider.js';
import type { Tool } from '../domain/tool.js';

export interface AgentRunInput {
  system: string;
  messages: AIMessage[];
}

/** Registro de una herramienta ejecutada durante el turno (para auditoría). */
export interface ExecutedToolCall {
  name: string;
  arguments: Record<string, unknown>;
  result: string;
}

export interface AgentRunResult {
  text: string;
  executedTools: ExecutedToolCall[];
}

/** Contrato del runner — permite fakes en los tests de los consumidores. */
export interface AgentRunnerPort {
  run(input: AgentRunInput): Promise<AgentRunResult>;
}

const FALLBACK_TEXT =
  'Uy, se me enredó el sistema un segundito 😅 ¿Me puedes repetir tu consulta porfa?';

/** Tope de rondas modelo→herramientas→modelo por turno, para no ciclar. */
const DEFAULT_MAX_TOOL_ROUNDS = 4;

export interface AgentRunnerOptions {
  provider: AIProvider;
  tools: Tool[];
  logger: Logger;
  maxToolRounds?: number;
}

/**
 * Bucle agéntico: llama al modelo; si pide herramientas, las ejecuta,
 * inyecta los resultados y vuelve a llamar, hasta obtener texto o agotar
 * las rondas. Los errores de herramientas NUNCA rompen el turno: se
 * entregan al modelo como resultado de error para que responda con gracia.
 */
export class AgentRunner implements AgentRunnerPort {
  private readonly provider: AIProvider;
  private readonly tools: Map<string, Tool>;
  private readonly logger: Logger;
  private readonly maxToolRounds: number;

  constructor(options: AgentRunnerOptions) {
    this.provider = options.provider;
    this.tools = new Map(options.tools.map((tool) => [tool.definition.name, tool]));
    this.logger = options.logger.child({ module: 'ai', component: 'AgentRunner' });
    this.maxToolRounds = options.maxToolRounds ?? DEFAULT_MAX_TOOL_ROUNDS;
  }

  async run(input: AgentRunInput): Promise<AgentRunResult> {
    const items: AIMessage[] = [...input.messages];
    const executedTools: ExecutedToolCall[] = [];
    const definitions = [...this.tools.values()].map((tool) => tool.definition);

    for (let round = 0; round <= this.maxToolRounds; round++) {
      const response: AIGenerateResult = await this.provider.generate({
        system: input.system,
        messages: items,
        tools: definitions,
      });

      if (response.toolCalls.length === 0) {
        return { text: response.text ?? FALLBACK_TEXT, executedTools };
      }

      for (const call of response.toolCalls) {
        items.push({ role: 'tool_call', id: call.id, name: call.name, arguments: call.arguments });
        const { args, result } = await this.executeToolCall(call);
        executedTools.push({ name: call.name, arguments: args, result });
        items.push({ role: 'tool_result', callId: call.id, content: result });
      }
    }

    this.logger.warn(
      { maxToolRounds: this.maxToolRounds, executed: executedTools.length },
      'Rondas de herramientas agotadas sin respuesta de texto',
    );
    return { text: FALLBACK_TEXT, executedTools };
  }

  private async executeToolCall(
    call: ToolCallRequest,
  ): Promise<{ args: Record<string, unknown>; result: string }> {
    const tool = this.tools.get(call.name);
    if (!tool) {
      this.logger.warn({ tool: call.name }, 'El modelo pidió una herramienta desconocida');
      return { args: {}, result: JSON.stringify({ error: `Herramienta desconocida: ${call.name}` }) };
    }

    let args: Record<string, unknown>;
    try {
      args = JSON.parse(call.arguments) as Record<string, unknown>;
    } catch {
      return { args: {}, result: JSON.stringify({ error: 'Argumentos inválidos (JSON malformado)' }) };
    }

    try {
      const result = await tool.execute(args);
      this.logger.debug({ tool: call.name }, 'Herramienta ejecutada');
      return { args, result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn({ tool: call.name, err: message }, 'Fallo al ejecutar herramienta');
      return {
        args,
        result: JSON.stringify({
          error: `La herramienta falló: ${message}. Discúlpate y ofrece intentarlo de nuevo en un momento.`,
        }),
      };
    }
  }
}
