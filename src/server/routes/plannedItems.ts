import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { parseEuroToCents } from "../lib/money.js";
import { markPlannedItemPaid } from "../lib/plannedItems.js";

const itemSchema = z.object({
  description: z.string().min(1).max(200),
  amount: z.string(),
  categoryId: z.number().int().nullable().default(null),
  recurrence: z.enum(["monthly", "once"]),
  nextDueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

interface PlannedItemRow {
  id: number;
  recurrence: "monthly" | "once";
  next_due_date: string;
}

export async function plannedItemsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/planned-items", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const items = db
      .prepare(
        `SELECT p.id, p.description, p.amount_cents, p.category_id, c.name AS category_name,
                p.recurrence, p.next_due_date
         FROM planned_items p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.household_id = ? AND p.archived = 0
         ORDER BY p.next_due_date`
      )
      .all(householdId);
    return reply.send(items);
  });

  app.post("/api/planned-items", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = itemSchema.parse(req.body);
    const db = getDb();

    let amountCents: number;
    try {
      amountCents = parseEuroToCents(body.amount);
    } catch {
      return reply.code(400).send({ error: "invalid_amount" });
    }

    if (body.categoryId !== null) {
      const category = db
        .prepare("SELECT id FROM categories WHERE id = ? AND household_id = ?")
        .get(body.categoryId, householdId);
      if (!category) return reply.code(400).send({ error: "category_not_found" });
    }

    const result = db
      .prepare(
        `INSERT INTO planned_items (household_id, description, amount_cents, category_id, recurrence, next_due_date)
         VALUES (?, ?, ?, ?, ?, ?)`
      )
      .run(householdId, body.description, amountCents, body.categoryId, body.recurrence, body.nextDueDate);

    return reply.send({ id: Number(result.lastInsertRowid) });
  });

  app.patch<{ Params: { id: string } }>("/api/planned-items/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const id = Number(req.params.id);
    const body = itemSchema.parse(req.body);
    const db = getDb();

    const existing = db
      .prepare("SELECT id FROM planned_items WHERE id = ? AND household_id = ?")
      .get(id, householdId);
    if (!existing) return reply.code(404).send({ error: "not_found" });

    let amountCents: number;
    try {
      amountCents = parseEuroToCents(body.amount);
    } catch {
      return reply.code(400).send({ error: "invalid_amount" });
    }

    if (body.categoryId !== null) {
      const category = db
        .prepare("SELECT id FROM categories WHERE id = ? AND household_id = ?")
        .get(body.categoryId, householdId);
      if (!category) return reply.code(400).send({ error: "category_not_found" });
    }

    db.prepare(
      `UPDATE planned_items
       SET description = ?, amount_cents = ?, category_id = ?, recurrence = ?, next_due_date = ?
       WHERE id = ?`
    ).run(body.description, amountCents, body.categoryId, body.recurrence, body.nextDueDate, id);

    return reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string } }>("/api/planned-items/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const id = Number(req.params.id);
    const db = getDb();
    db.prepare("DELETE FROM planned_items WHERE id = ? AND household_id = ?").run(id, householdId);
    return reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>("/api/planned-items/:id/mark-paid", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const id = Number(req.params.id);
    const db = getDb();

    const item = db
      .prepare(
        "SELECT id, recurrence, next_due_date FROM planned_items WHERE id = ? AND household_id = ? AND archived = 0"
      )
      .get(id, householdId) as PlannedItemRow | undefined;
    if (!item) return reply.code(404).send({ error: "not_found" });

    markPlannedItemPaid(db, item);
    return reply.send({ ok: true });
  });
}
