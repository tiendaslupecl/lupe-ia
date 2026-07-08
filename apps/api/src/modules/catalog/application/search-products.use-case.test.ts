import { describe, expect, it, vi } from 'vitest';
import { ValidationError } from '../../../shared/domain/domain-error.js';
import type { CatalogService } from '../domain/catalog-service.js';
import { SearchProductsUseCase } from './search-products.use-case.js';

function makeCatalog(): CatalogService {
  return {
    searchProducts: vi.fn().mockResolvedValue([]),
    searchBySku: vi.fn(),
    searchByColor: vi.fn(),
    getProduct: vi.fn(),
    getVariants: vi.fn(),
    getStock: vi.fn(),
    getPrice: vi.fn(),
  };
}

describe('SearchProductsUseCase', () => {
  it('rechaza búsquedas vacías con ValidationError', async () => {
    const useCase = new SearchProductsUseCase(makeCatalog());

    await expect(useCase.execute({ query: '   ' })).rejects.toBeInstanceOf(ValidationError);
  });

  it('delega en el catálogo con el término normalizado', async () => {
    const catalog = makeCatalog();
    const useCase = new SearchProductsUseCase(catalog);

    await useCase.execute({ query: '  polera roja  ', limit: 5 });

    expect(catalog.searchProducts).toHaveBeenCalledWith('polera roja', 5);
  });
});
