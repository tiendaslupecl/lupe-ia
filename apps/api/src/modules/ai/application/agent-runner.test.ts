import { describe, expect, it } from 'vitest';
import type { Logger } from '../../../shared/logging/logger.js';
import type { AIGenerateInput, AIGenerateResult, AIProvider } from '../domain/ai-provider.js';
import type { Tool } from '../domain/tool.js';
import { AgentRunner } from './agent-runner.js';

const noopLogger: Logger = {
  debug() {},
  info() {},
  warn() {},
  error() {},
  child() {
    return this;
  },
};

/** Proveedor guionado: devuelve las respuestas en orden y registra las llamadas. */
function scriptedProvider(script: AIGenerateResult[]): AIProvider & { calls: AIGenerateInput[] } {
  const calls: AIGenerateInput[] = [];
  return {
    calls,
    async generate(input: AIGenerateInput): Promise<AIGenerateResult> {
      calls.push(input);
      const next = script.shift();
      if (!next) throw new Error('script agotado');
      return next;
    },
  };
}

function fakeTool(name: string, result: string | (() => Promise<string>)): Tool & { received: unknown[] } {
  const received: unknown[] = [];
  return {
    received,
    definition: { name, description: 'tool de prueba', parameters: { type: 'object' } },
    async execute(args) {
      received.push(args);
      return typeof result === 'string' ? result : result();
    },
  };
}

describe('AgentRunner', () => {
  it('devuelve el texto directamente cuando no hay tool calls', async () => {
    const provider = scriptedProvider([{ text: 'Hola 😊', toolCalls: [] }]);
    const runner = new AgentRunner({ provider, tools: [], logger: noopLogger });

    const result = await runner.run({ system: 'sys', messages: [{ role: 'user', content: 'hola' }] });

    expect(result.text).toBe('Hola 😊');
    expect(result.executedTools).toEqual([]);
  });

  it('ejecuta la herramienta y reinyecta el resultado al modelo', async () => {
    const provider = scriptedProvider([
      {
        text: null,
        toolCalls: [{ id: 'call_1', name: 'search_products', arguments: '{"query":"hilo negro"}' }],
      },
      { text: 'Encontré estos hilos 😊 ¿Para máquina doméstica o industrial?', toolCalls: [] },
    ]);
    const tool = fakeTool('search_products', '{"found":2}');
    const runner = new AgentRunner({ provider, tools: [tool], logger: noopLogger });

    const result = await runner.run({ system: 'sys', messages: [{ role: 'user', content: 'hilo' }] });

    expect(result.text).toContain('Encontré');
    expect(tool.received).toEqual([{ query: 'hilo negro' }]);
    expect(result.executedTools).toEqual([
      { name: 'search_products', arguments: { query: 'hilo negro' }, result: '{"found":2}' },
    ]);

    // La segunda llamada al modelo debe incluir el tool_call y su resultado.
    const secondCall = provider.calls[1]!;
    expect(secondCall.messages).toContainEqual({
      role: 'tool_call',
      id: 'call_1',
      name: 'search_products',
      arguments: '{"query":"hilo negro"}',
    });
    expect(secondCall.messages).toContainEqual({
      role: 'tool_result',
      callId: 'call_1',
      content: '{"found":2}',
    });
  });

  it('convierte los errores de herramienta en un resultado de error (no rompe el turno)', async () => {
    const provider = scriptedProvider([
      { text: null, toolCalls: [{ id: 'c1', name: 'search_products', arguments: '{"query":"x"}' }] },
      { text: 'Uy, dame un segundo y lo reviso 😊 ¿Te aviso al toque?', toolCalls: [] },
    ]);
    const tool = fakeTool('search_products', async () => {
      throw new Error('Shopify no respondió tras 3 intento(s)');
    });
    const runner = new AgentRunner({ provider, tools: [tool], logger: noopLogger });

    const result = await runner.run({ system: 'sys', messages: [{ role: 'user', content: 'x' }] });

    expect(result.text).toContain('Uy');
    expect(result.executedTools[0]!.result).toContain('La herramienta falló');
  });

  it('responde con error legible ante herramienta desconocida', async () => {
    const provider = scriptedProvider([
      { text: null, toolCalls: [{ id: 'c1', name: 'no_existe', arguments: '{}' }] },
      { text: 'ok', toolCalls: [] },
    ]);
    const runner = new AgentRunner({ provider, tools: [], logger: noopLogger });

    const result = await runner.run({ system: 'sys', messages: [] });

    expect(result.executedTools[0]!.result).toContain('Herramienta desconocida');
  });

  it('corta el bucle al agotar las rondas de herramientas', async () => {
    const loopResponse: AIGenerateResult = {
      text: null,
      toolCalls: [{ id: 'c', name: 't', arguments: '{}' }],
    };
    const provider = scriptedProvider([loopResponse, loopResponse, loopResponse]);
    const tool = fakeTool('t', '{}');
    const runner = new AgentRunner({ provider, tools: [tool], logger: noopLogger, maxToolRounds: 2 });

    const result = await runner.run({ system: 'sys', messages: [] });

    expect(result.text).toBeTruthy(); // fallback amable, nunca vacío
    expect(provider.calls).toHaveLength(3); // rondas 0, 1 y 2
  });
});
