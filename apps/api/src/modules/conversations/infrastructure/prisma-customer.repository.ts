import type { PrismaClient } from '@prisma/client';
import type { Customer } from '../domain/entities.js';
import type { CreateCustomerInput, CustomerRepository } from '../domain/repositories.js';

export class PrismaCustomerRepository implements CustomerRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async create(input: CreateCustomerInput): Promise<Customer> {
    const customer = await this.prisma.customer.create({
      data: {
        phone: input.phone ?? null,
        name: input.name ?? null,
      },
    });
    return {
      id: customer.id,
      phone: customer.phone,
      name: customer.name,
      createdAt: customer.createdAt,
    };
  }
}
