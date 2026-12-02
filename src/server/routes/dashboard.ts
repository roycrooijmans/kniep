import type { FastifyInstance } from "fastify";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { getBudgetMonthLines } from "../lib/budgetMonth.js";
import { getUpcomingForMonth } from "../lib/plannedItems.js";

interface SumRow {
  total: number | null;
}

interface CountRow {
  total: number;
}

interface LastImportRow {
  imported_at: string | null;
}

export async function dashboardRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/dashboard", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const monthStr = `${year}-${String(month).padStart(2, "0")}`;

    const categories = getBudgetMonthLines(db, householdId, year, month);

    const incomeRow = db
      .prepare(
        `SELECT SUM(amount_cents) AS total FROM transactions
         WHERE household_id = ? AND type = 'income' AND strftime('%Y-%m', date) = ?`
      )
      .get(householdId, monthStr) as unknown as SumRow;

    // Total spent must count every expense this month, including ones with
    // no category yet -- summing the per-category breakdown instead would
    // silently drop uncategorized spending from "Wat gaat eruit?" and
    // overstate what's left to spend.
    const spentRow = db
      .prepare(
        `SELECT -SUM(amount_cents) AS total FROM transactions
         WHERE household_id = ? AND type = 'expense' AND strftime('%Y-%m', date) = ?`
      )
      .get(householdId, monthStr) as unknown as SumRow;

    // Income doesn't need a budget category, so only expenses count here.
    const uncategorizedRow = db
      .prepare(
        `SELECT COUNT(*) AS total FROM transactions
         WHERE household_id = ? AND category_id IS NULL AND type = 'expense'`
      )
      .get(householdId) as unknown as CountRow;

    const lastImportRow = db
      .prepare(
        `SELECT MAX(ib.imported_at) AS imported_at FROM import_batches ib
         JOIN accounts a ON a.id = ib.account_id
         WHERE a.household_id = ?`
      )
      .get(householdId) as unknown as LastImportRow;

    const incomeCents = incomeRow.total ?? 0;
    const spentCents = spentRow.total ?? 0;
    const allocatedCents = categories.reduce((sum, c) => sum + c.allocated_cents, 0);
    const upcoming = getUpcomingForMonth(db, householdId, year, month);
    // Upcoming obligations reduce what's actually left to spend, even though
    // they haven't posted as transactions yet -- see masterprompt §9.
    const remainingCents = allocatedCents - spentCents - upcoming.totalCents;
    const overBudget = categories.filter((c) => c.spent_cents > c.allocated_cents);

    return reply.send({
      year,
      month,
      incomeCents,
      spentCents,
      allocatedCents,
      upcomingCents: upcoming.totalCents,
      remainingCents,
      categories: categories.map((c) => ({
        categoryId: c.category_id,
        categoryName: c.category_name,
        allocatedCents: c.allocated_cents,
        spentCents: c.spent_cents,
        upcomingCents: c.upcoming_cents,
        remainingCents: c.allocated_cents - c.spent_cents - c.upcoming_cents,
      })),
      overBudgetCategoryNames: overBudget.map((c) => c.category_name),
      uncategorizedCount: uncategorizedRow.total,
      lastImportAt: lastImportRow.imported_at,
    });
  });
}
