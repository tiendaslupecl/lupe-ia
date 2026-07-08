import type { CatalogService } from '../domain/catalog-service.js';
import type { Product } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface GetProductInput {
  productId: string;
}

export class GetProductUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: GetProductInput): Promise<Product> {
    const productId = input.productId.trim();
    if (!productId) {
      throw new ValidationError('El ID de producto no puede estar vacío');
    }
    return this.catalog.getProduct(productId);
  }
}
