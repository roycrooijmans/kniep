import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { getMonthTotals, getCategoryBreakdown, getHistory, getCategoryAverages } from "../lib/insights.js";

const monthQuerySchema = z.object({
  year: z.coerce.number().int(),
  month: z.coerce.number().int().min(1).max(12),
  accountId: z.coerce.number().int().optional(),
});

const historyQuerySchema = z.object({
  months: z.coerce.number().int().min(1).max(36).default(12),
  accountId: z.coerce.number().int().optional(),
  categoryId: z.coerce.number().int().optional(),
});

function assertOwnAccount(
  db: ReturnType<typeof getDb>,
  householdId: number,
  accountId: number | undefined
): void {
  if (accountId === undefined) return;
  const account = db
    .prepare("SELECT id FROM accounts WHERE id = ? AND household_id = ?")
    .get(accountId, householdId);
  if (!account) throw new Error("account_not_found");
}

function assertOwnCategory(
  db: ReturnType<typeof getDb>,
  householdId: number,
  categoryId: number | undefined
): void {
  if (categoryId === undefined) return;
  const category = db
    .prepare("SELECT id FROM categories WHERE id = ? AND household_id = ?")
    .get(categoryId, householdId);
  if (!category) throw new Error("category_not_found");
}

export async function insightsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/insights/month", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const query = monthQuerySchema.parse(req.query);
    const db = getDb();

    try {
      assertOwnAccount(db, householdId, query.accountId);
    } catch {
      return reply.code(400).send({ error: "account_not_found" });
    }

    const accountId = query.accountId ?? null;
    const totals = getMonthTotals(db, householdId, query.year, query.month, accountId);
    const categories = getCategoryBreakdown(db, householdId, query.year, query.month, accountId);

    return reply.send({ ...totals, categories });
  });

  app.get("/api/insights/history", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const query = historyQuerySchema.parse(req.query);
    const db = getDb();

    try {
      assertOwnAccount(db, householdId, query.accountId);
      assertOwnCategory(db, householdId, query.categoryId);
    } catch (err) {
      const message = err instanceof Error ? err.message : "invalid_filter";
      return reply.code(400).send({ error: message });
    }

    const accountId = query.accountId ?? null;
    const categoryId = query.categoryId ?? null;
    const months = getHistory(db, householdId, query.months, accountId, categoryId);
    const averages = getCategoryAverages(db, householdId, query.months, accountId);

    return reply.send({ months, averages });
  });
}
