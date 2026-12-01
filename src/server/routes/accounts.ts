import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { parseEuroToCents } from "../lib/money.js";

const createAccountSchema = z.object({
  name: z.string().min(1),
  type: z.enum(["checking", "savings"]),
  inBudget: z.boolean().default(true),
  openingBalance: z.string().default("0"),
});

export async function accountsRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/accounts", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const accounts = db
      .prepare(
        `SELECT id, name, type, in_budget, opening_balance_cents,
                opening_balance_cents + COALESCE((
                  SELECT SUM(amount_cents) FROM transactions
                  WHERE transactions.account_id = accounts.id
                ), 0) AS balance_cents
         FROM accounts WHERE household_id = ? ORDER BY id`
      )
      .all(householdId);
    return reply.send(accounts);
  });

  app.post("/api/accounts", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = createAccountSchema.parse(req.body);

    let openingBalanceCents: number;
    try {
      openingBalanceCents = parseEuroToCents(body.openingBalance);
    } catch {
      return reply.code(400).send({ error: "invalid_amount" });
    }

    const db = getDb();
    const result = db
      .prepare(
        "INSERT INTO accounts (household_id, name, type, in_budget, opening_balance_cents) VALUES (?, ?, ?, ?, ?)"
      )
      .run(householdId, body.name, body.type, body.inBudget ? 1 : 0, openingBalanceCents);

    return reply.send({ id: result.lastInsertRowid });
  });
}
