import type { getDb } from "../db/index.js";
import { getUpcomingForMonth } from "./plannedItems.js";

interface TemplateRow {
  id: number;
}

interface BudgetMonthRow {
  id: number;
}

export function getTemplateId(db: ReturnType<typeof getDb>, householdId: number): number {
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
export function getOrCreateBudgetMonth(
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

export interface BudgetMonthLine {
  category_id: number;
  category_name: string;
  allocated_cents: number;
  spent_cents: number;
  upcoming_cents: number;
}

export function getBudgetMonthLines(
  db: ReturnType<typeof getDb>,
  householdId: number,
  year: number,
  month: number
): BudgetMonthLine[] {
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
    .all(householdId, monthStr, budgetMonthId, templateId, householdId) as unknown as Omit<
    BudgetMonthLine,
    "upcoming_cents"
  >[];

  const upcoming = getUpcomingForMonth(db, householdId, year, month);
  return lines.map((l) => ({ ...l, upcoming_cents: upcoming.byCategory.get(l.category_id) ?? 0 }));
}
