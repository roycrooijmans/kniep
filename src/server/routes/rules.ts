import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb, runInTransaction } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { matchRule } from "../lib/categoryRules.js";

const ruleSchema = z.object({
  pattern: z.string().trim().min(1).max(200),
  categoryId: z.number().int(),
});

interface CategoryRow {
  id: number;
}

function assertOwnCategory(db: ReturnType<typeof getDb>, householdId: number, categoryId: number): void {
  const category = db
    .prepare("SELECT id FROM categories WHERE id = ? AND household_id = ?")
    .get(categoryId, householdId) as CategoryRow | undefined;
  if (!category) throw new Error("category_not_found");
}

export async function rulesRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/rules", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const rules = db
      .prepare(
        `SELECT r.id, r.match_pattern, r.category_id, c.name AS category_name
         FROM category_rules r
         JOIN categories c ON c.id = r.category_id
         WHERE r.household_id = ?
         ORDER BY r.match_pattern`
      )
      .all(householdId);
    return reply.send(rules);
  });

  app.post("/api/rules", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = ruleSchema.parse(req.body);
    const db = getDb();

    try {
      assertOwnCategory(db, householdId, body.categoryId);
    } catch {
      return reply.code(400).send({ error: "category_not_found" });
    }

    const result = db
      .prepare(
        "INSERT INTO category_rules (household_id, match_pattern, category_id) VALUES (?, ?, ?)"
      )
      .run(householdId, body.pattern, body.categoryId);

    return reply.send({ id: result.lastInsertRowid });
  });

  app.patch<{ Params: { id: string } }>("/api/rules/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = ruleSchema.parse(req.body);
    const db = getDb();

    try {
      assertOwnCategory(db, householdId, body.categoryId);
    } catch {
      return reply.code(400).send({ error: "category_not_found" });
    }

    const result = db
      .prepare(
        "UPDATE category_rules SET match_pattern = ?, category_id = ? WHERE id = ? AND household_id = ?"
      )
      .run(body.pattern, body.categoryId, Number(req.params.id), householdId);

    if (result.changes === 0) return reply.code(404).send({ error: "not_found" });
    return reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string } }>("/api/rules/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const result = db
      .prepare("DELETE FROM category_rules WHERE id = ? AND household_id = ?")
      .run(Number(req.params.id), householdId);

    if (result.changes === 0) return reply.code(404).send({ error: "not_found" });
    return reply.send({ ok: true });
  });

  // Applies every rule to every currently uncategorized expense transaction
  // in the household -- how a newly created rule reaches transactions that
  // already existed before it, and how several similar transactions get
  // categorized in one action.
  app.post("/api/rules/apply", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();

    const rules = db
      .prepare("SELECT id, match_pattern, category_id FROM category_rules WHERE household_id = ?")
      .all(householdId) as unknown as { id: number; match_pattern: string; category_id: number }[];

    if (rules.length === 0) {
      return reply.send({ updated: 0 });
    }

    const uncategorized = db
      .prepare(
        `SELECT id, description FROM transactions
         WHERE household_id = ? AND type = 'expense' AND category_id IS NULL`
      )
      .all(householdId) as unknown as { id: number; description: string | null }[];

    const updates = uncategorized
      .map((t) => ({ id: t.id, match: matchRule(rules, t.description ?? "") }))
      .filter((u) => u.match !== null) as { id: number; match: { category_id: number } }[];

    runInTransaction(() => {
      const update = db.prepare("UPDATE transactions SET category_id = ? WHERE id = ?");
      for (const u of updates) {
        update.run(u.match.category_id, u.id);
      }
    });

    return reply.send({ updated: updates.length });
  });
}
