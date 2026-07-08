import type { CatalogService } from '../domain/catalog-service.js';
import type { Product } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface SearchByColorInput {
  color: string;
  limit?: number;
}

export class SearchByColorUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: SearchByColorInput): Promise<Product[]> {
    const color = input.color.trim();
    if (!color) {
      throw new ValidationError('El color no puede estar vacío');
    }
    return this.catalog.searchByColor(color, input.limit);
  }
}
