/**
 * Repositorios en memoria para tests (excluidos del build de producción
 * vía tsconfig.build.json). Implementan los mismos puertos que las
 * versiones Prisma, así los tests del flujo /chat no necesitan base de datos.
 */
import { randomUUID } from 'node:crypto';
import type { Conversation, Customer, StoredMessage } from '../domain/entities.js';
import type {
  AppendMessageInput,
  ConversationRepository,
  CreateCustomerInput,
  CustomerRepository,
} from '../domain/repositories.js';

export class InMemoryCustomerRepository implements CustomerRepository {
  readonly customers: Customer[] = [];

  async create(input: CreateCustomerInput): Promise<Customer> {
    const customer: Customer = {
      id: randomUUID(),
      phone: input.phone ?? null,
      name: input.name ?? null,
      createdAt: new Date(),
    };
    this.customers.push(customer);
    return customer;
  }
}

export class InMemoryConversationRepository implements ConversationRepository {
  readonly conversations: Conversation[] = [];
  readonly messages: StoredMessage[] = [];

  async create(customerId: string): Promise<Conversation> {
    const now = new Date();
    const conversation: Conversation = {
      id: randomUUID(),
      customerId,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };
    this.conversations.push(conversation);
    return conversation;
  }

  async findById(id: string): Promise<Conversation | null> {
    return this.conversations.find((conversation) => conversation.id === id) ?? null;
  }

  async appendMessage(input: AppendMessageInput): Promise<StoredMessage> {
    const message: StoredMessage = {
      id: randomUUID(),
      conversationId: input.conversationId,
      role: input.role,
      content: input.content,
      metadata: input.metadata ?? null,
      createdAt: new Date(),
    };
    this.messages.push(message);
    const conversation = await this.findById(input.conversationId);
    if (conversation) {
      conversation.updatedAt = message.createdAt;
    }
    return message;
  }

  async getMessages(conversationId: string, limit = 50): Promise<StoredMessage[]> {
    return this.messages
      .filter((message) => message.conversationId === conversationId)
      .slice(-limit);
  }
}
