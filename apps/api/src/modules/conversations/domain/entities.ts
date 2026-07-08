/**
 * Entidades del dominio conversacional.
 * Reflejan el esquema Prisma (fuente de verdad: prisma/schema.prisma),
 * pero el dominio no importa @prisma/client: el mapeo vive en infrastructure/.
 */

export type ConversationStatus = 'ACTIVE' | 'CLOSED' | 'HANDED_OFF';

export type MessageRole = 'USER' | 'ASSISTANT' | 'TOOL';

export interface Customer {
  id: string;
  /** E.164 (+56912345678). Null mientras la conversación no venga de WhatsApp. */
  phone: string | null;
  name: string | null;
  createdAt: Date;
}

export interface Conversation {
  id: string;
  customerId: string;
  status: ConversationStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface StoredMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  /** Datos auxiliares (ej: nombre de la herramienta en mensajes TOOL). */
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}
