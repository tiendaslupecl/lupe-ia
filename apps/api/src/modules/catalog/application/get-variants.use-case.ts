import type { CatalogService } from '../domain/catalog-service.js';
import type { ProductVariant } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface GetVariantsInput {
  productId: string;
}

export class GetVariantsUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: GetVariantsInput): Promise<ProductVariant[]> {
    const productId = input.productId.trim();
    if (!productId) {
      throw new ValidationError('El ID de producto no puede estar vacío');
    }
    return this.catalog.getVariants(productId);
  }
}
