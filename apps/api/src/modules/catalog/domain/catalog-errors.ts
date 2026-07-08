import { DomainError, NotFoundError } from '../../../shared/domain/domain-error.js';

export class ProductNotFoundError extends NotFoundError {}

export class VariantNotFoundError extends NotFoundError {}

/**
 * Shopify no respondió (timeouts/5xx/throttling agotando reintentos).
 * La capa de presentación lo traduce a 503.
 */
export class CatalogUnavailableError extends DomainError {
  readonly code = 'CATALOG_UNAVAILABLE';
}

/**
 * Shopify respondió pero con un error no recuperable (credenciales
 * inválidas, query malformada, permisos). Reintentar no lo arregla.
 * La capa de presentación lo traduce a 502.
 */
export class CatalogIntegrationError extends DomainError {
  readonly code = 'CATALOG_INTEGRATION_ERROR';
}
