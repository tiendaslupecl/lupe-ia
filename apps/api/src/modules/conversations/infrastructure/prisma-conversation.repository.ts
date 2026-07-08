import type { Message, Prisma, PrismaClient, Conversation as PrismaConversation } from '@prisma/client';
import type { Conversation, StoredMessage } from '../domain/entities.js';
import type { AppendMessageInput, ConversationRepository } from '../domain/repositories.js';

const DEFAULT_HISTORY_LIMIT = 50;

function mapConversation(row: PrismaConversation): Conversation {
  return {
    id: row.id,
    customerId: row.customerId,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapMessage(row: Message): StoredMessage {
  return {
    id: row.id,
    conversationId: row.conversationId,
    role: row.role,
    content: row.content,
    metadata: (row.metadata as Record<string, unknown> | null) ?? null,
    createdAt: row.createdAt,
  };
}

export class PrismaConversationRepository implements ConversationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(customerId: string): Promise<Conversation> {
    const conversation = await this.prisma.conversation.create({ data: { customerId } });
    return mapConversation(conversation);
  }

  async findById(id: string): Promise<Conversation | null> {
    const conversation = await this.prisma.conversation.findUnique({ where: { id } });
    return conversation ? mapConversation(conversation) : null;
  }

  async appendMessage(input: AppendMessageInput): Promise<StoredMessage> {
    // Transacción: el mensaje y el "toque" de updatedAt van juntos.
    const [message] = await this.prisma.$transaction([
      this.prisma.message.create({
        data: {
          conversationId: input.conversationId,
          role: input.role,
          content: input.content,
          metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
        },
      }),
      this.prisma.conversation.update({
        where: { id: input.conversationId },
        data: { updatedAt: new Date() },
      }),
    ]);
    return mapMessage(message);
  }

  async getMessages(conversationId: string, limit = DEFAULT_HISTORY_LIMIT): Promise<StoredMessage[]> {
    // Últimos N por fecha, devueltos en orden cronológico.
    const rows = await this.prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    return rows.reverse().map(mapMessage);
  }
}
