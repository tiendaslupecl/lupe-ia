import type { CatalogService } from '../domain/catalog-service.js';
import type { StockLevel } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface GetStockInput {
  variantId: string;
}

export class GetStockUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: GetStockInput): Promise<StockLevel> {
    const variantId = input.variantId.trim();
    if (!variantId) {
      throw new ValidationError('El ID de variante no puede estar vacío');
    }
    return this.catalog.getStock(variantId);
  }
}
