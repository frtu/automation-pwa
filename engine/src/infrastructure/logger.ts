/** The subset of Fastify's pino logger used outside the HTTP layer. */
export interface Logger {
  info(details: object, message: string): void;
  warn(details: object, message: string): void;
  error(details: object, message: string): void;
}
