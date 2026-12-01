import type { FastifyInstance } from "fastify";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";

export async function categoriesRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/categories", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const categories = db
      .prepare(
        "SELECT id, name, parent_id, carryover, target_cents FROM categories WHERE household_id = ? AND archived = 0 ORDER BY name"
      )
      .all(householdId);
    return reply.send(categories);
  });
}
