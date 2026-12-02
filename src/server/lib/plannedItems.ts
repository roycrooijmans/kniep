import type { getDb } from "../db/index.js";

// Last day of (year, month) as YYYY-MM-DD, used as the cutoff for "due by
// this month" -- day 0 of the following month rolls back to the last day
// of the target month.
function endOfMonth(year: number, month: number): string {
  const d = new Date(year, month, 0);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export interface UpcomingByCategory {
  byCategory: Map<number, number>;
  uncategorizedCents: number;
  totalCents: number;
}

// An item counts as "upcoming" for a month once its next_due_date falls on
// or before that month's last day -- this also surfaces items that are
// already overdue (unpaid from an earlier month), since those still need
// to be paid and shouldn't silently disappear from the available-to-spend
// calculation.
export function getUpcomingForMonth(
  db: ReturnType<typeof getDb>,
  householdId: number,
  year: number,
  month: number
): UpcomingByCategory {
  const cutoff = endOfMonth(year, month);
  const rows = db
    .prepare(
      `SELECT category_id, amount_cents FROM planned_items
       WHERE household_id = ? AND archived = 0 AND next_due_date <= ?`
    )
    .all(householdId, cutoff) as unknown as { category_id: number | null; amount_cents: number }[];

  const byCategory = new Map<number, number>();
  let uncategorizedCents = 0;
  let totalCents = 0;
  for (const row of rows) {
    totalCents += row.amount_cents;
    if (row.category_id === null) {
      uncategorizedCents += row.amount_cents;
    } else {
      byCategory.set(row.category_id, (byCategory.get(row.category_id) ?? 0) + row.amount_cents);
    }
  }
  return { byCategory, uncategorizedCents, totalCents };
}

function addOneMonth(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const next = new Date(y, m - 1 + 1, d);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-${String(next.getDate()).padStart(2, "0")}`;
}

interface PlannedItemRow {
  id: number;
  recurrence: "monthly" | "once";
  next_due_date: string;
}

// Marking an item paid is the only thing that advances or retires it --
// there's no automatic matching against transactions, per the masterprompt's
// "do not build an advanced financial calendar or forecasting engine".
export function markPlannedItemPaid(db: ReturnType<typeof getDb>, item: PlannedItemRow): void {
  if (item.recurrence === "once") {
    db.prepare("UPDATE planned_items SET archived = 1 WHERE id = ?").run(item.id);
  } else {
    db.prepare("UPDATE planned_items SET next_due_date = ? WHERE id = ?").run(
      addOneMonth(item.next_due_date),
      item.id
    );
  }
}
