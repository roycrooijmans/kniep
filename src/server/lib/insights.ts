import type { getDb } from "../db/index.js";
import { getTemplateId, getOrCreateBudgetMonth } from "./budgetMonth.js";

export interface MonthTotals {
  incomeCents: number;
  expensesCents: number;
}

// Account filtering is optional throughout this module -- insights without
// it cover the whole household, matching how the dashboard and budget
// pages already treat "no account selected" as "all accounts".
export function getMonthTotals(
  db: ReturnType<typeof getDb>,
  householdId: number,
  year: number,
  month: number,
  accountId: number | null
): MonthTotals {
  const monthStr = `${year}-${String(month).padStart(2, "0")}`;
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS income_cents,
         COALESCE(-SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expenses_cents
       FROM transactions
       WHERE household_id = ? AND strftime('%Y-%m', date) = ?
         AND (? IS NULL OR account_id = ?)`
    )
    .get(householdId, monthStr, accountId, accountId) as unknown as {
    income_cents: number;
    expenses_cents: number;
  };
  return { incomeCents: row.income_cents, expensesCents: row.expenses_cents };
}

export interface CategoryBreakdownLine {
  category_id: number;
  category_name: string;
  allocated_cents: number;
  spent_cents: number;
}

// Deliberately independent of getBudgetMonthLines (which also folds in
// upcoming planned items for the "what's left to spend" calculation) --
// this report is about actual budget-vs-spend history, not this month's
// remaining capacity.
export function getCategoryBreakdown(
  db: ReturnType<typeof getDb>,
  householdId: number,
  year: number,
  month: number,
  accountId: number | null
): CategoryBreakdownLine[] {
  const templateId = getTemplateId(db, householdId);
  const budgetMonthId = getOrCreateBudgetMonth(db, householdId, year, month);
  const monthStr = `${year}-${String(month).padStart(2, "0")}`;

  return db
    .prepare(
      `SELECT c.id AS category_id, c.name AS category_name,
              COALESCE(bml.allocated_cents, btl.amount_cents, 0) AS allocated_cents,
              COALESCE((
                SELECT -SUM(t.amount_cents) FROM transactions t
                WHERE t.household_id = ? AND t.category_id = c.id AND t.type = 'expense'
                  AND strftime('%Y-%m', t.date) = ?
                  AND (? IS NULL OR t.account_id = ?)
              ), 0) AS spent_cents
       FROM categories c
       LEFT JOIN budget_month_lines bml
         ON bml.category_id = c.id AND bml.budget_month_id = ?
       LEFT JOIN budget_template_lines btl
         ON btl.category_id = c.id AND btl.template_id = ?
       WHERE c.household_id = ? AND c.archived = 0
       ORDER BY c.name`
    )
    .all(
      householdId,
      monthStr,
      accountId,
      accountId,
      budgetMonthId,
      templateId,
      householdId
    ) as unknown as CategoryBreakdownLine[];
}

export interface HistoryMonth {
  year: number;
  month: number;
  incomeCents: number;
  expensesCents: number;
}

// Last `months` calendar months up to and including the current one, oldest
// first -- a fixed lookback rather than "all history", in keeping with
// "do not build an advanced analytics platform".
function lastMonths(count: number): { year: number; month: number }[] {
  const now = new Date();
  const result: { year: number; month: number }[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    result.push({ year: d.getFullYear(), month: d.getMonth() + 1 });
  }
  return result;
}

export function getHistory(
  db: ReturnType<typeof getDb>,
  householdId: number,
  months: number,
  accountId: number | null,
  categoryId: number | null
): HistoryMonth[] {
  return lastMonths(months).map(({ year, month }) => {
    const monthStr = `${year}-${String(month).padStart(2, "0")}`;
    const row = db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'income' THEN amount_cents ELSE 0 END), 0) AS income_cents,
           COALESCE(-SUM(CASE WHEN type = 'expense' THEN amount_cents ELSE 0 END), 0) AS expenses_cents
         FROM transactions
         WHERE household_id = ? AND strftime('%Y-%m', date) = ?
           AND (? IS NULL OR account_id = ?)
           AND (? IS NULL OR category_id = ?)`
      )
      .get(
        householdId,
        monthStr,
        accountId,
        accountId,
        categoryId,
        categoryId
      ) as unknown as { income_cents: number; expenses_cents: number };
    return { year, month, incomeCents: row.income_cents, expensesCents: row.expenses_cents };
  });
}

export interface CategoryAverage {
  categoryId: number;
  categoryName: string;
  avgCents: number;
}

// Average is total spend over the window divided by the fixed window
// length, not by the number of months with data -- a category only paid
// twice in twelve months should average low, not look like a €X/month habit.
export function getCategoryAverages(
  db: ReturnType<typeof getDb>,
  householdId: number,
  months: number,
  accountId: number | null
): CategoryAverage[] {
  const windowStart = lastMonths(months)[0];
  const startStr = `${windowStart.year}-${String(windowStart.month).padStart(2, "0")}-01`;

  const rows = db
    .prepare(
      `SELECT c.id AS category_id, c.name AS category_name,
              COALESCE(-SUM(t.amount_cents), 0) AS total_cents
       FROM categories c
       LEFT JOIN transactions t
         ON t.category_id = c.id AND t.type = 'expense' AND t.date >= ?
            AND (? IS NULL OR t.account_id = ?)
       WHERE c.household_id = ? AND c.archived = 0
       GROUP BY c.id, c.name`
    )
    .all(startStr, accountId, accountId, householdId) as unknown as {
    category_id: number;
    category_name: string;
    total_cents: number;
  }[];

  return rows
    .map((r) => ({
      categoryId: r.category_id,
      categoryName: r.category_name,
      avgCents: Math.round(r.total_cents / months),
    }))
    .filter((r) => r.avgCents > 0)
    .sort((a, b) => b.avgCents - a.avgCents);
}
