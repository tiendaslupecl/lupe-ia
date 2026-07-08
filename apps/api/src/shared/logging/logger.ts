/**
 * Interfaz mínima de logger estructural, compatible con Pino
 * (y por lo tanto con `app.log` de Fastify). Los módulos dependen
 * de esta interfaz, no de Pino directamente, para poder inyectar
 * loggers falsos en tests.
 */
export interface Logger {
  debug(obj: unknown, msg?: string): void;
  info(obj: unknown, msg?: string): void;
  warn(obj: unknown, msg?: string): void;
  error(obj: unknown, msg?: string): void;
  child(bindings: Record<string, unknown>): Logger;
}
