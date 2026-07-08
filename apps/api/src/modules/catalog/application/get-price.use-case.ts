import type { CatalogService } from '../domain/catalog-service.js';
import type { Money } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface GetPriceInput {
  variantId: string;
}

export class GetPriceUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: GetPriceInput): Promise<Money> {
    const variantId = input.variantId.trim();
    if (!variantId) {
      throw new ValidationError('El ID de variante no puede estar vacío');
    }
    return this.catalog.getPrice(variantId);
  }
}
