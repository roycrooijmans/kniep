import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb, runInTransaction } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { parseEuroToCents } from "../lib/money.js";

const transactionSchema = z.object({
  accountId: z.number().int(),
  categoryId: z.number().int().nullable().default(null),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  amount: z.string().min(1),
  type: z.enum(["income", "expense", "transfer"]),
  direction: z.enum(["in", "out"]).optional(),
  description: z.string().max(500).optional().default(""),
  rememberPattern: z.string().trim().max(200).optional(),
});

function rememberRuleIfRequested(
  db: ReturnType<typeof getDb>,
  householdId: number,
  categoryId: number | null,
  rememberPattern: string | undefined
): void {
  if (!categoryId || !rememberPattern) return;

  const existing = db
    .prepare(
      "SELECT id FROM category_rules WHERE household_id = ? AND match_pattern = ? COLLATE NOCASE"
    )
    .get(householdId, rememberPattern) as { id: number } | undefined;

  if (existing) {
    db.prepare("UPDATE category_rules SET category_id = ? WHERE id = ?").run(categoryId, existing.id);
  } else {
    db.prepare(
      "INSERT INTO category_rules (household_id, match_pattern, category_id) VALUES (?, ?, ?)"
    ).run(householdId, rememberPattern, categoryId);
  }
}

function signedCents(amountCents: number, type: string, direction?: string): number {
  if (type === "income") return amountCents;
  if (type === "expense") return -amountCents;
  return direction === "in" ? amountCents : -amountCents;
}

interface AccountRow {
  id: number;
}

function assertOwnAccount(db: ReturnType<typeof getDb>, householdId: number, accountId: number): void {
  const account = db
    .prepare("SELECT id FROM accounts WHERE id = ? AND household_id = ?")
    .get(accountId, householdId) as AccountRow | undefined;
  if (!account) {
    throw new Error("account_not_found");
  }
}

export async function transactionsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/transactions", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const transactions = db
      .prepare(
        `SELECT t.id, t.date, t.amount_cents, t.type, t.description, t.source,
                t.account_id, a.name AS account_name,
                t.category_id, c.name AS category_name
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.household_id = ?
         ORDER BY t.date DESC, t.id DESC
         LIMIT 200`
      )
      .all(householdId);
    return reply.send(transactions);
  });

  app.post("/api/transactions", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = transactionSchema.parse(req.body);
    const db = getDb();

    if (body.type === "transfer" && !body.direction) {
      return reply.code(400).send({ error: "direction_required" });
    }

    let amountCents: number;
    try {
      amountCents = Math.abs(parseEuroToCents(body.amount));
    } catch {
      return reply.code(400).send({ error: "invalid_amount" });
    }

    try {
      assertOwnAccount(db, householdId, body.accountId);
    } catch {
      return reply.code(400).send({ error: "account_not_found" });
    }

    const result = runInTransaction(() => {
      const inserted = db
        .prepare(
          `INSERT INTO transactions
            (household_id, account_id, date, amount_cents, type, category_id, description, source)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'manual')`
        )
        .run(
          householdId,
          body.accountId,
          body.date,
          signedCents(amountCents, body.type, body.direction),
          body.type,
          body.categoryId,
          body.description
        );
      rememberRuleIfRequested(db, householdId, body.categoryId, body.rememberPattern);
      return inserted;
    });

    return reply.send({ id: result.lastInsertRowid });
  });

  app.patch<{ Params: { id: string } }>("/api/transactions/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = transactionSchema.parse(req.body);
    const db = getDb();
    const id = Number(req.params.id);

    if (body.type === "transfer" && !body.direction) {
      return reply.code(400).send({ error: "direction_required" });
    }

    let amountCents: number;
    try {
      amountCents = Math.abs(parseEuroToCents(body.amount));
    } catch {
      return reply.code(400).send({ error: "invalid_amount" });
    }

    try {
      assertOwnAccount(db, householdId, body.accountId);
    } catch {
      return reply.code(400).send({ error: "account_not_found" });
    }

    const result = runInTransaction(() => {
      const updated = db
        .prepare(
          `UPDATE transactions
           SET account_id = ?, date = ?, amount_cents = ?, type = ?, category_id = ?, description = ?
           WHERE id = ? AND household_id = ?`
        )
        .run(
          body.accountId,
          body.date,
          signedCents(amountCents, body.type, body.direction),
          body.type,
          body.categoryId,
          body.description,
          id,
          householdId
        );
      if (updated.changes > 0) {
        rememberRuleIfRequested(db, householdId, body.categoryId, body.rememberPattern);
      }
      return updated;
    });

    if (result.changes === 0) {
      return reply.code(404).send({ error: "not_found" });
    }
    return reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string } }>("/api/transactions/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const result = db
      .prepare("DELETE FROM transactions WHERE id = ? AND household_id = ?")
      .run(Number(req.params.id), householdId);

    if (result.changes === 0) {
      return reply.code(404).send({ error: "not_found" });
    }
    return reply.send({ ok: true });
  });
}
