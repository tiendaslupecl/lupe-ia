/**
 * @lupe/shared — contratos compartidos entre la API y el panel web.
 *
 * Aquí viven los tipos que cruzan la frontera HTTP (DTOs de respuesta,
 * enums de estado, etc.) para que backend y frontend nunca se
 * desincronicen. Mantener este paquete SIN dependencias de runtime.
 */

export const CONVERSATION_STATUSES = ['ACTIVE', 'CLOSED', 'HANDED_OFF'] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];

export function isConversationStatus(value: string): value is ConversationStatus {
  return (CONVERSATION_STATUSES as readonly string[]).includes(value);
}

/** Respuesta del endpoint GET /health de la API. */
export interface HealthResponse {
  status: 'ok';
  service: string;
  environment: string;
  timestamp: string;
}
