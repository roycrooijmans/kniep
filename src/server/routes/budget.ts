import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb, runInTransaction } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { parseEuroToCents } from "../lib/money.js";
import { getTemplateId, getOrCreateBudgetMonth, getBudgetMonthLines } from "../lib/budgetMonth.js";

const templatePutSchema = z.object({
  lines: z.array(
    z.object({
      categoryId: z.number().int(),
      amount: z.string(),
    })
  ),
});

const monthPatchSchema = z.object({
  amount: z.string(),
});

const monthParamsSchema = z.object({
  year: z.coerce.number().int(),
  month: z.coerce.number().int().min(1).max(12),
});

export async function budgetRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/budget/template", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const templateId = getTemplateId(db, householdId);

    const lines = db
      .prepare(
        `SELECT c.id AS category_id, c.name AS category_name,
                COALESCE(l.amount_cents, 0) AS amount_cents
         FROM categories c
         LEFT JOIN budget_template_lines l ON l.category_id = c.id AND l.template_id = ?
         WHERE c.household_id = ? AND c.archived = 0
         ORDER BY c.name`
      )
      .all(templateId, householdId);

    return reply.send(lines);
  });

  app.put("/api/budget/template", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = templatePutSchema.parse(req.body);
    const db = getDb();
    const templateId = getTemplateId(db, householdId);

    let parsed: { categoryId: number; amountCents: number }[];
    try {
      parsed = body.lines.map((l) => ({
        categoryId: l.categoryId,
        amountCents: parseEuroToCents(l.amount),
      }));
    } catch {
      return reply.code(400).send({ error: "invalid_amount" });
    }

    const ownCategoryIds = new Set(
      (db.prepare("SELECT id FROM categories WHERE household_id = ?").all(householdId) as {
        id: number;
      }[]).map((c) => c.id)
    );

    runInTransaction(() => {
      db.prepare("DELETE FROM budget_template_lines WHERE template_id = ?").run(templateId);
      const insert = db.prepare(
        "INSERT INTO budget_template_lines (template_id, category_id, amount_cents) VALUES (?, ?, ?)"
      );
      for (const line of parsed) {
        if (line.amountCents === 0) continue;
        if (!ownCategoryIds.has(line.categoryId)) continue;
        insert.run(templateId, line.categoryId, line.amountCents);
      }
    });

    return reply.send({ ok: true });
  });

  app.get<{ Params: { year: string; month: string } }>(
    "/api/budget/months/:year/:month",
    async (req, reply) => {
      const householdId = getHouseholdId(req);
      const { year, month } = monthParamsSchema.parse(req.params);
      const db = getDb();
      const lines = getBudgetMonthLines(db, householdId, year, month);

      return reply.send(lines);
    }
  );

  app.patch<{ Params: { year: string; month: string; categoryId: string } }>(
    "/api/budget/months/:year/:month/categories/:categoryId",
    async (req, reply) => {
      const householdId = getHouseholdId(req);
      const { year, month } = monthParamsSchema.parse(req.params);
      const categoryId = Number(req.params.categoryId);
      const body = monthPatchSchema.parse(req.body);
      const db = getDb();

      let amountCents: number;
      try {
        amountCents = parseEuroToCents(body.amount);
      } catch {
        return reply.code(400).send({ error: "invalid_amount" });
      }

      const category = db
        .prepare("SELECT id FROM categories WHERE id = ? AND household_id = ?")
        .get(categoryId, householdId);
      if (!category) {
        return reply.code(400).send({ error: "category_not_found" });
      }

      const budgetMonthId = getOrCreateBudgetMonth(db, householdId, year, month);

      const existing = db
        .prepare(
          "SELECT id FROM budget_month_lines WHERE budget_month_id = ? AND category_id = ?"
        )
        .get(budgetMonthId, categoryId) as { id: number } | undefined;

      if (existing) {
        db.prepare("UPDATE budget_month_lines SET allocated_cents = ? WHERE id = ?").run(
          amountCents,
          existing.id
        );
      } else {
        db.prepare(
          "INSERT INTO budget_month_lines (budget_month_id, category_id, allocated_cents) VALUES (?, ?, ?)"
        ).run(budgetMonthId, categoryId, amountCents);
      }

      return reply.send({ ok: true });
    }
  );
}
