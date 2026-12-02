import type { DatabaseSync } from "node:sqlite";

const DEFAULT_CATEGORIES = [
  "Wonen",
  "Boodschappen",
  "Mobiliteit",
  "Verzekeringen",
  "Abonnementen",
  "Kinderen",
  "Kleding",
  "Horeca",
  "Uitjes",
  "Vakantie",
  "Onderhoud",
  "Reserveringen",
  "Overig",
];

export function seedDefaultCategories(db: DatabaseSync, householdId: number | bigint): void {
  const stmt = db.prepare("INSERT INTO categories (household_id, name) VALUES (?, ?)");
  for (const name of DEFAULT_CATEGORIES) {
    stmt.run(householdId, name);
  }
}

// Each household has exactly one standard budget template ("the" monthly
// budget); there is no multi-template UI, so this just creates the row.
export function seedDefaultBudgetTemplate(db: DatabaseSync, householdId: number | bigint): void {
  db.prepare("INSERT INTO budget_templates (household_id, name) VALUES (?, 'Standaard')").run(
    householdId
  );
}
