import type { ToolDefinition } from './ai-provider.js';

/**
 * Herramienta ejecutable por el agente. `execute` recibe los argumentos
 * ya parseados y devuelve un string (normalmente JSON compacto) que se
 * entrega al modelo como resultado.
 *
 * Las herramientas NUNCA deben dejar que el modelo vea stack traces:
 * los errores se capturan en el AgentRunner y se convierten en un
 * resultado de error legible.
 */
export interface Tool {
  readonly definition: ToolDefinition;
  execute(args: Record<string, unknown>): Promise<string>;
}
