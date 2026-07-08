import { DomainError } from '../../../shared/domain/domain-error.js';

/**
 * El proveedor de IA no respondió (timeouts/5xx/rate limit agotando
 * reintentos). La capa de presentación lo traduce a 503.
 */
export class AIUnavailableError extends DomainError {
  readonly code = 'AI_UNAVAILABLE';
}

/**
 * El proveedor respondió con un error no recuperable (API key inválida,
 * petición malformada). Reintentar no lo arregla. Se traduce a 502.
 */
export class AIIntegrationError extends DomainError {
  readonly code = 'AI_INTEGRATION_ERROR';
}
