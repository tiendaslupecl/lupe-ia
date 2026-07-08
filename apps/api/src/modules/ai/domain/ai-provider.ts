/**
 * Puerto de IA: abstracción sobre el proveedor de modelos de lenguaje.
 * La aplicación NUNCA importa un SDK/API de un proveedor concreto —
 * OpenAI, Anthropic o Gemini se implementan en infrastructure/ contra
 * esta interfaz (ver ADR-0009).
 */

/** Mensajes del hilo de conversación en formato neutro (sin forma de ningún proveedor). */
export type AIMessage =
  | { role: 'user'; content: string }
  | { role: 'assistant'; content: string }
  /** El modelo pidió ejecutar una herramienta (se re-inyecta en el siguiente turno). */
  | { role: 'tool_call'; id: string; name: string; arguments: string }
  /** Resultado de la herramienta ejecutada, asociado por callId. */
  | { role: 'tool_result'; callId: string; content: string };

/** Definición de una herramienta expuesta al modelo (JSON Schema en parameters). */
export interface ToolDefinition {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

/** Solicitud del modelo de ejecutar una herramienta. `arguments` es JSON crudo. */
export interface ToolCallRequest {
  id: string;
  name: string;
  arguments: string;
}

export interface AIGenerateInput {
  /** Prompt de sistema (personalidad y reglas de Lupe). */
  system: string;
  messages: AIMessage[];
  tools?: ToolDefinition[];
}

export interface AIGenerateResult {
  /** Texto de respuesta; null si el modelo solo pidió herramientas. */
  text: string | null;
  toolCalls: ToolCallRequest[];
}

export interface AIProvider {
  generate(input: AIGenerateInput): Promise<AIGenerateResult>;
}
