import type { Conversation, Customer, MessageRole, StoredMessage } from './entities.js';

/** Interfaces de repositorio (puertos). Implementadas con Prisma en infrastructure/. */

export interface CreateCustomerInput {
  phone?: string | null;
  name?: string | null;
}

export interface CustomerRepository {
  create(input: CreateCustomerInput): Promise<Customer>;
}

export interface AppendMessageInput {
  conversationId: string;
  role: MessageRole;
  content: string;
  metadata?: Record<string, unknown>;
}

export interface ConversationRepository {
  create(customerId: string): Promise<Conversation>;
  findById(id: string): Promise<Conversation | null>;
  /** Guarda un mensaje y actualiza el updatedAt de la conversación. */
  appendMessage(input: AppendMessageInput): Promise<StoredMessage>;
  /** Últimos `limit` mensajes, en orden cronológico ascendente. */
  getMessages(conversationId: string, limit?: number): Promise<StoredMessage[]>;
}
