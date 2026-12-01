import type { FastifyReply, FastifyRequest } from "fastify";

export async function requireAuth(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  if (!req.session.get("userId")) {
    reply.code(401).send({ error: "not_authenticated" });
  }
}
