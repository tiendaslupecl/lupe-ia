import type { CatalogService } from '../domain/catalog-service.js';
import type { ProductVariant } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface SearchBySkuInput {
  sku: string;
}

export class SearchBySkuUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: SearchBySkuInput): Promise<ProductVariant[]> {
    const sku = input.sku.trim();
    if (!sku) {
      throw new ValidationError('El SKU no puede estar vacío');
    }
    return this.catalog.searchBySku(sku);
  }
}
