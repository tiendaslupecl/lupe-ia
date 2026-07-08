import type { CatalogService } from '../domain/catalog-service.js';
import type { Product } from '../domain/product.js';
import { ValidationError } from '../../../shared/domain/domain-error.js';

export interface SearchProductsInput {
  query: string;
  limit?: number;
}

export class SearchProductsUseCase {
  constructor(private readonly catalog: CatalogService) {}

  async execute(input: SearchProductsInput): Promise<Product[]> {
    const query = input.query.trim();
    if (!query) {
      throw new ValidationError('El término de búsqueda no puede estar vacío');
    }
    return this.catalog.searchProducts(query, input.limit);
  }
}
