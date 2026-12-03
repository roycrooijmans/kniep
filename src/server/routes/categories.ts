import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";

const createCategorySchema = z.object({
  name: z.string().trim().min(1).max(100),
});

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

  app.post("/api/categories", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = createCategorySchema.parse(req.body);
    const db = getDb();

    const existing = db
      .prepare(
        "SELECT id FROM categories WHERE household_id = ? AND archived = 0 AND name = ? COLLATE NOCASE"
      )
      .get(householdId, body.name);
    if (existing) return reply.code(400).send({ error: "category_exists" });

    const result = db
      .prepare("INSERT INTO categories (household_id, name) VALUES (?, ?)")
      .run(householdId, body.name);

    return reply.send({ id: Number(result.lastInsertRowid), name: body.name });
  });

  app.patch<{ Params: { id: string } }>("/api/categories/:id/archive", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();

    const result = db
      .prepare("UPDATE categories SET archived = 1 WHERE id = ? AND household_id = ?")
      .run(Number(req.params.id), householdId);

    if (result.changes === 0) return reply.code(404).send({ error: "not_found" });
    return reply.send({ ok: true });
  });
}
