import "@fastify/session";

declare module "fastify" {
  interface Session {
    userId?: number;
    householdId?: number;
  }
}
