import type { CatalogService } from '../domain/catalog-service.js';
import { SearchProductsUseCase } from './search-products.use-case.js';
import { SearchBySkuUseCase } from './search-by-sku.use-case.js';
import { SearchByColorUseCase } from './search-by-color.use-case.js';
import { GetProductUseCase } from './get-product.use-case.js';
import { GetVariantsUseCase } from './get-variants.use-case.js';
import { GetStockUseCase } from './get-stock.use-case.js';
import { GetPriceUseCase } from './get-price.use-case.js';

/**
 * Composición de los casos de uso del módulo (inyección manual,
 * sin contenedor de DI — ver ADR-0007, regla 3).
 */
export function buildCatalogUseCases(catalogService: CatalogService) {
  return {
    searchProducts: new SearchProductsUseCase(catalogService),
    searchBySku: new SearchBySkuUseCase(catalogService),
    searchByColor: new SearchByColorUseCase(catalogService),
    getProduct: new GetProductUseCase(catalogService),
    getVariants: new GetVariantsUseCase(catalogService),
    getStock: new GetStockUseCase(catalogService),
    getPrice: new GetPriceUseCase(catalogService),
  };
}

export type CatalogUseCases = ReturnType<typeof buildCatalogUseCases>;
