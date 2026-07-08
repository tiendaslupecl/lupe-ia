/**
 * Errores de dominio base. Los módulos definen los suyos extendiendo
 * estas clases; la capa de presentación los traduce a códigos HTTP.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class NotFoundError extends DomainError {
  readonly code = 'NOT_FOUND';
}

export class ValidationError extends DomainError {
  readonly code = 'VALIDATION_ERROR';
}

export class ConflictError extends DomainError {
  readonly code = 'CONFLICT';
}
