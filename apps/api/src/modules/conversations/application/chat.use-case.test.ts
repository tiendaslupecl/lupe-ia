import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type { AgentRunInput, AgentRunResult, AgentRunnerPort } from '../../ai/application/agent-runner.js';
import { ConversationNotFoundError } from '../domain/conversation-errors.js';
import {
  InMemoryConversationRepository,
  InMemoryCustomerRepository,
} from '../testing/in-memory-repositories.js';
import { ChatUseCase } from './chat.use-case.js';

function fakeAgent(result: AgentRunResult): AgentRunnerPort & { runs: AgentRunInput[] } {
  const runs: AgentRunInput[] = [];
  return {
    runs,
    async run(input: AgentRunInput): Promise<AgentRunResult> {
      runs.push(input);
      return result;
    },
  };
}

function makeUseCase(agentResult?: AgentRunResult) {
  const customers = new InMemoryCustomerRepository();
  const conversations = new InMemoryConversationRepository();
  const agentRunner = fakeAgent(
    agentResult ?? { text: '¡Hola! ¿Qué andas buscando? 😊', executedTools: [] },
  );
  const useCase = new ChatUseCase({ customers, conversations, agentRunner });
  return { useCase, customers, conversations, agentRunner };
}

describe('ChatUseCase', () => {
  it('crea cliente anónimo y conversación nueva cuando no hay conversationId', async () => {
    const { useCase, customers, conversations } = makeUseCase();

    const result = await useCase.execute({ message: 'hola' });

    expect(customers.customers).toHaveLength(1);
    expect(customers.customers[0]!.phone).toBeNull();
    expect(conversations.conversations).toHaveLength(1);
    expect(result.conversationId).toBe(conversations.conversations[0]!.id);
    expect(result.message).toContain('Hola');
  });

  it('guarda el mensaje del usuario y la respuesta del asistente', async () => {
    const { useCase, conversations } = makeUseCase();

    await useCase.execute({ message: 'Necesito hilo negro' });

    const roles = conversations.messages.map((m) => m.role);
    expect(roles).toEqual(['USER', 'ASSISTANT']);
    expect(conversations.messages[0]!.content).toBe('Necesito hilo negro');
  });

  it('persiste el rastro de herramientas como mensajes TOOL', async () => {
    const { useCase, conversations } = makeUseCase({
      text: 'Encontré 2 hilos 😊 ¿Para qué máquina es?',
      executedTools: [
        { name: 'search_products', arguments: { query: 'hilo negro' }, result: '{"found":2}' },
      ],
    });

    await useCase.execute({ message: 'hilo negro' });

    const roles = conversations.messages.map((m) => m.role);
    expect(roles).toEqual(['USER', 'TOOL', 'ASSISTANT']);
    const toolMessage = conversations.messages[1]!;
    expect(JSON.parse(toolMessage.content)).toEqual({
      tool: 'search_products',
      arguments: { query: 'hilo negro' },
      result: '{"found":2}',
    });
    expect(toolMessage.metadata).toEqual({ tool: 'search_products' });
  });

  it('continúa una conversación existente sin crear otro cliente', async () => {
    const { useCase, customers, conversations } = makeUseCase();
    const first = await useCase.execute({ message: 'hola' });

    await useCase.execute({ message: '¿tienen hilo?', conversationId: first.conversationId });

    expect(customers.customers).toHaveLength(1);
    expect(conversations.conversations).toHaveLength(1);
    expect(conversations.messages.filter((m) => m.role === 'USER')).toHaveLength(2);
  });

  it('envía el historial al agente sin los mensajes TOOL', async () => {
    const { useCase, conversations, agentRunner } = makeUseCase();
    const first = await useCase.execute({ message: 'hola' });
    await conversations.appendMessage({
      conversationId: first.conversationId,
      role: 'TOOL',
      content: '{"tool":"search_products"}',
    });

    await useCase.execute({ message: 'sigo aquí', conversationId: first.conversationId });

    const lastRun = agentRunner.runs.at(-1)!;
    expect(lastRun.messages.every((m) => m.role === 'user' || m.role === 'assistant')).toBe(true);
    expect(lastRun.messages.at(-1)).toEqual({ role: 'user', content: 'sigo aquí' });
  });

  it('rechaza mensajes vacíos', async () => {
    const { useCase } = makeUseCase();

    await expect(useCase.execute({ message: '   ' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('lanza ConversationNotFoundError si el conversationId no existe', async () => {
    const { useCase } = makeUseCase();

    await expect(
      useCase.execute({ message: 'hola', conversationId: 'no-existe' }),
    ).rejects.toBeInstanceOf(ConversationNotFoundError);
  });
});
