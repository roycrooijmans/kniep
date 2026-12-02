import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb, runInTransaction } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { parseIngCsv } from "../lib/ingImport.js";
import { matchRule } from "../lib/categoryRules.js";

const previewSchema = z.object({
  accountId: z.number().int(),
  csvText: z.string().min(1),
});

const confirmSchema = z.object({
  accountId: z.number().int(),
  rows: z.array(
    z.object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      description: z.string().max(500),
      amountCents: z.number().int().positive(),
      type: z.enum(["income", "expense"]),
      categoryId: z.number().int().nullable().default(null),
    })
  ),
});

interface AccountRow {
  id: number;
}

function assertOwnAccount(db: ReturnType<typeof getDb>, householdId: number, accountId: number): void {
  const account = db
    .prepare("SELECT id FROM accounts WHERE id = ? AND household_id = ?")
    .get(accountId, householdId) as AccountRow | undefined;
  if (!account) throw new Error("account_not_found");
}

interface ExistingTxRow {
  date: string;
  amount_cents: number;
  description: string | null;
}

// A row counts as a duplicate when the same account already has a
// transaction on that date for that exact (signed) amount -- regardless of
// source, so a CSV re-import and a manual entry that got overtaken by the
// bank feed both get caught. Matching description too marks it as certain;
// otherwise it's flagged for the user to decide.
function findDuplicateStatus(
  existing: ExistingTxRow[],
  date: string,
  signedAmountCents: number,
  description: string
): "none" | "likely" | "possible" {
  const sameDayAmount = existing.filter((t) => t.date === date && t.amount_cents === signedAmountCents);
  if (sameDayAmount.length === 0) return "none";
  if (sameDayAmount.some((t) => (t.description ?? "") === description)) return "likely";
  return "possible";
}

export async function importRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.post("/api/import/ing/preview", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = previewSchema.parse(req.body);
    const db = getDb();

    try {
      assertOwnAccount(db, householdId, body.accountId);
    } catch {
      return reply.code(400).send({ error: "account_not_found" });
    }

    let parsed;
    try {
      parsed = parseIngCsv(body.csvText);
    } catch (err) {
      const message = err instanceof Error ? err.message : "parse_failed";
      return reply.code(400).send({ error: message });
    }

    if (parsed.length === 0) {
      return reply.send({ rows: [] });
    }

    const minDate = parsed.reduce((min, r) => (r.date < min ? r.date : min), parsed[0].date);
    const maxDate = parsed.reduce((max, r) => (r.date > max ? r.date : max), parsed[0].date);

    const existing = db
      .prepare(
        `SELECT date, amount_cents, description FROM transactions
         WHERE account_id = ? AND date BETWEEN ? AND ?`
      )
      .all(body.accountId, minDate, maxDate) as unknown as ExistingTxRow[];

    const rules = db
      .prepare("SELECT id, match_pattern, category_id FROM category_rules WHERE household_id = ?")
      .all(householdId) as unknown as { id: number; match_pattern: string; category_id: number }[];

    const rows = parsed.map((r) => {
      const signedAmountCents = r.type === "income" ? r.amountCents : -r.amountCents;
      const duplicateStatus = findDuplicateStatus(existing, r.date, signedAmountCents, r.description);
      const suggestedCategoryId = r.type === "expense" ? matchRule(rules, r.description)?.category_id ?? null : null;
      return {
        date: r.date,
        description: r.description,
        amountCents: r.amountCents,
        type: r.type,
        duplicateStatus,
        suggestedCategoryId,
      };
    });

    return reply.send({ rows });
  });

  app.post("/api/import/ing/confirm", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = confirmSchema.parse(req.body);
    const db = getDb();

    try {
      assertOwnAccount(db, householdId, body.accountId);
    } catch {
      return reply.code(400).send({ error: "account_not_found" });
    }

    if (body.rows.length === 0) {
      return reply.code(400).send({ error: "no_rows" });
    }

    const ownCategoryIds = new Set(
      (db.prepare("SELECT id FROM categories WHERE household_id = ?").all(householdId) as {
        id: number;
      }[]).map((c) => c.id)
    );
    for (const row of body.rows) {
      if (row.categoryId !== null && !ownCategoryIds.has(row.categoryId)) {
        return reply.code(400).send({ error: "category_not_found" });
      }
    }

    const batchId = runInTransaction(() => {
      const batchResult = db
        .prepare("INSERT INTO import_batches (account_id, row_count) VALUES (?, ?)")
        .run(body.accountId, body.rows.length);
      const insertedBatchId = Number(batchResult.lastInsertRowid);

      const insert = db.prepare(
        `INSERT INTO transactions
          (household_id, account_id, date, amount_cents, type, category_id, description, source, import_batch_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'import', ?)`
      );
      for (const row of body.rows) {
        const signedAmountCents = row.type === "income" ? row.amountCents : -row.amountCents;
        insert.run(
          householdId,
          body.accountId,
          row.date,
          signedAmountCents,
          row.type,
          row.categoryId,
          row.description,
          insertedBatchId
        );
      }
      return insertedBatchId;
    });

    return reply.send({ ok: true, importBatchId: batchId, imported: body.rows.length });
  });
}
