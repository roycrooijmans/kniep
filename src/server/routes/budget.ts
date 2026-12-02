import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb, runInTransaction } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { parseEuroToCents } from "../lib/money.js";

interface TemplateRow {
  id: number;
}

interface BudgetMonthRow {
  id: number;
}

function getTemplateId(db: ReturnType<typeof getDb>, householdId: number): number {
  const row = db
    .prepare("SELECT id FROM budget_templates WHERE household_id = ? LIMIT 1")
    .get(householdId) as TemplateRow | undefined;
  if (!row) throw new Error("template_not_found");
  return row.id;
}

// A budget_months row only records which template a month started from; it
// carries no line snapshot. budget_month_lines holds overrides only -- a
// category with no override row simply follows the (possibly later-edited)
// standard template, which is what lets editing the template retroactively
// affect any month the user hasn't explicitly adjusted yet.
function getOrCreateBudgetMonth(
  db: ReturnType<typeof getDb>,
  householdId: number,
  year: number,
  month: number
): number {
  const existing = db
    .prepare("SELECT id FROM budget_months WHERE household_id = ? AND year = ? AND month = ?")
    .get(householdId, year, month) as BudgetMonthRow | undefined;
  if (existing) return existing.id;

  const templateId = getTemplateId(db, householdId);
  const result = db
    .prepare(
      "INSERT INTO budget_months (household_id, year, month, based_on_template_id) VALUES (?, ?, ?, ?)"
    )
    .run(householdId, year, month, templateId);
  return Number(result.lastInsertRowid);
}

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
      const templateId = getTemplateId(db, householdId);
      const budgetMonthId = getOrCreateBudgetMonth(db, householdId, year, month);

      const monthStr = `${year}-${String(month).padStart(2, "0")}`;

      const lines = db
        .prepare(
          `SELECT c.id AS category_id, c.name AS category_name,
                  COALESCE(bml.allocated_cents, btl.amount_cents, 0) AS allocated_cents,
                  COALESCE((
                    SELECT -SUM(t.amount_cents) FROM transactions t
                    WHERE t.household_id = ? AND t.category_id = c.id
                      AND t.type = 'expense' AND strftime('%Y-%m', t.date) = ?
                  ), 0) AS spent_cents
           FROM categories c
           LEFT JOIN budget_month_lines bml
             ON bml.category_id = c.id AND bml.budget_month_id = ?
           LEFT JOIN budget_template_lines btl
             ON btl.category_id = c.id AND btl.template_id = ?
           WHERE c.household_id = ? AND c.archived = 0
           ORDER BY c.name`
        )
        .all(householdId, monthStr, budgetMonthId, templateId, householdId);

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
