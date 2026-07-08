import { ValidationError } from '../../../shared/domain/domain-error.js';
import type { AIMessage } from '../../ai/domain/ai-provider.js';
import type { AgentRunnerPort } from '../../ai/application/agent-runner.js';
import type { Conversation } from '../domain/entities.js';
import type { ConversationRepository, CustomerRepository } from '../domain/repositories.js';
import { ConversationNotFoundError } from '../domain/conversation-errors.js';
import { LUPE_SYSTEM_PROMPT } from './lupe-prompt.js';

export interface ChatInput {
  message: string;
  /** Si se omite, se crea un cliente anónimo y una conversación nueva. */
  conversationId?: string;
}

export interface ChatResult {
  conversationId: string;
  message: string;
}

export interface ChatUseCaseDeps {
  customers: CustomerRepository;
  conversations: ConversationRepository;
  agentRunner: AgentRunnerPort;
}

/** Mensajes de historial que se envían al modelo por turno. */
const HISTORY_LIMIT = 20;
/** Tope de tamaño del resultado de herramienta persistido (auditoría, no contexto). */
const TOOL_RESULT_MAX_CHARS = 4000;

/**
 * Orquestador del flujo de conversación:
 * valida → resuelve conversación → guarda mensaje del usuario →
 * ejecuta el agente (IA + herramientas) → persiste rastro y respuesta.
 */
export class ChatUseCase {
  constructor(private readonly deps: ChatUseCaseDeps) {}

  async execute(input: ChatInput): Promise<ChatResult> {
    const text = input.message.trim();
    if (!text) {
      throw new ValidationError('El mensaje no puede estar vacío');
    }

    const conversation = await this.resolveConversation(input.conversationId);

    await this.deps.conversations.appendMessage({
      conversationId: conversation.id,
      role: 'USER',
      content: text,
    });

    const history = await this.deps.conversations.getMessages(conversation.id, HISTORY_LIMIT);
    const messages: AIMessage[] = history
      .filter((message) => message.role !== 'TOOL')
      .map((message) =>
        message.role === 'USER'
          ? { role: 'user' as const, content: message.content }
          : { role: 'assistant' as const, content: message.content },
      );

    const result = await this.deps.agentRunner.run({ system: LUPE_SYSTEM_PROMPT, messages });

    // Rastro de herramientas: se persiste como mensajes TOOL para auditoría
    // (qué consultó Lupe y qué le respondió el catálogo), pero no se
    // re-inyecta al modelo en turnos futuros.
    for (const tool of result.executedTools) {
      await this.deps.conversations.appendMessage({
        conversationId: conversation.id,
        role: 'TOOL',
        content: JSON.stringify({
          tool: tool.name,
          arguments: tool.arguments,
          result: truncate(tool.result, TOOL_RESULT_MAX_CHARS),
        }),
        metadata: { tool: tool.name },
      });
    }

    await this.deps.conversations.appendMessage({
      conversationId: conversation.id,
      role: 'ASSISTANT',
      content: result.text,
    });

    return { conversationId: conversation.id, message: result.text };
  }

  private async resolveConversation(conversationId?: string): Promise<Conversation> {
    if (conversationId) {
      const existing = await this.deps.conversations.findById(conversationId);
      if (!existing) {
        throw new ConversationNotFoundError(`Conversación ${conversationId} no encontrada`);
      }
      return existing;
    }
    const customer = await this.deps.customers.create({});
    return this.deps.conversations.create(customer.id);
  }
}

function truncate(value: string, maxChars: number): string {
  return value.length > maxChars ? `${value.slice(0, maxChars)}…[truncado]` : value;
}
