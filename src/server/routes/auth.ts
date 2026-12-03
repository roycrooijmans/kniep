import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb, runInTransaction } from "../db/index.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { seedDefaultCategories, seedDefaultBudgetTemplate } from "../db/seed.js";

const registerSchema = z.object({
  householdName: z.string().min(1),
  name: z.string().min(1),
  email: z.string().email(),
  password: z.string().min(8),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

interface UserRow {
  id: number;
  household_id: number;
  email: string;
  password_hash: string;
  name: string;
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  // Registration is only allowed while no household exists yet. This is a
  // single-household app (see masterprompt §6/§13) -- there is no public
  // sign-up flow.
  app.post("/api/auth/register", async (req, reply) => {
    const db = getDb();
    const existing = db.prepare("SELECT id FROM households LIMIT 1").get();
    if (existing) {
      return reply.code(403).send({ error: "household_already_exists" });
    }

    const body = registerSchema.parse(req.body);
    const passwordHash = await hashPassword(body.password);

    const result = runInTransaction(() => {
      const household = db
        .prepare("INSERT INTO households (name) VALUES (?)")
        .run(body.householdName);
      const user = db
        .prepare(
          "INSERT INTO users (household_id, email, password_hash, name) VALUES (?, ?, ?, ?)"
        )
        .run(household.lastInsertRowid, body.email, passwordHash, body.name);
      seedDefaultCategories(db, household.lastInsertRowid);
      seedDefaultBudgetTemplate(db, household.lastInsertRowid);
      return { householdId: household.lastInsertRowid, userId: user.lastInsertRowid };
    });

    req.session.set("userId", result.userId as number);
    req.session.set("householdId", result.householdId as number);
    return reply.send({ ok: true });
  });

  app.post("/api/auth/login", async (req, reply) => {
    const body = loginSchema.parse(req.body);
    const db = getDb();
    const user = db
      .prepare("SELECT * FROM users WHERE email = ?")
      .get(body.email) as UserRow | undefined;

    if (!user || !(await verifyPassword(user.password_hash, body.password))) {
      return reply.code(401).send({ error: "invalid_credentials" });
    }

    req.session.set("userId", user.id);
    req.session.set("householdId", user.household_id);
    return reply.send({ ok: true, name: user.name });
  });

  app.post("/api/auth/logout", async (req, reply) => {
    await req.session.destroy();
    return reply.send({ ok: true });
  });

  // Wipes every row belonging to the household so a fresh one can be
  // registered -- this is a single-household app (see register above), so
  // there is no "which household" to pick: there is only ever one.
  app.delete("/api/household", async (req, reply) => {
    const householdId = req.session.get("householdId");
    if (!householdId) return reply.code(401).send({ error: "not_authenticated" });

    const db = getDb();
    runInTransaction(() => {
      db.prepare(
        "UPDATE transactions SET transfer_pair_id = NULL WHERE household_id = ?"
      ).run(householdId);
      db.prepare(
        "DELETE FROM budget_month_lines WHERE budget_month_id IN (SELECT id FROM budget_months WHERE household_id = ?)"
      ).run(householdId);
      db.prepare("DELETE FROM budget_months WHERE household_id = ?").run(householdId);
      db.prepare(
        "DELETE FROM budget_template_lines WHERE template_id IN (SELECT id FROM budget_templates WHERE household_id = ?)"
      ).run(householdId);
      db.prepare("DELETE FROM budget_templates WHERE household_id = ?").run(householdId);
      db.prepare("DELETE FROM transactions WHERE household_id = ?").run(householdId);
      db.prepare(
        "DELETE FROM import_batches WHERE account_id IN (SELECT id FROM accounts WHERE household_id = ?)"
      ).run(householdId);
      db.prepare("DELETE FROM category_rules WHERE household_id = ?").run(householdId);
      db.prepare("DELETE FROM planned_items WHERE household_id = ?").run(householdId);
      db.prepare("DELETE FROM categories WHERE household_id = ?").run(householdId);
      db.prepare("DELETE FROM accounts WHERE household_id = ?").run(householdId);
      db.prepare("DELETE FROM users WHERE household_id = ?").run(householdId);
      db.prepare("DELETE FROM households WHERE id = ?").run(householdId);
    });

    await req.session.destroy();
    return reply.send({ ok: true });
  });

  app.get("/api/auth/me", async (req, reply) => {
    const userId = req.session.get("userId");
    if (!userId) return reply.code(401).send({ error: "not_authenticated" });

    const db = getDb();
    const user = db
      .prepare("SELECT id, name, email, household_id FROM users WHERE id = ?")
      .get(userId);
    return reply.send(user);
  });
}
