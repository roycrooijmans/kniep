import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { getDb } from "../db/index.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";
import { hashPassword, verifyPassword } from "../lib/password.js";

const createUserSchema = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(8),
});

const changeOwnPasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8),
});

const resetPasswordSchema = z.object({
  newPassword: z.string().min(8),
});

export async function usersRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/users", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const db = getDb();
    const users = db
      .prepare("SELECT id, name, email FROM users WHERE household_id = ? ORDER BY id")
      .all(householdId);
    return reply.send(users);
  });

  app.post("/api/users", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const body = createUserSchema.parse(req.body);
    const db = getDb();

    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(body.email);
    if (existing) return reply.code(400).send({ error: "email_in_use" });

    const passwordHash = await hashPassword(body.password);
    const result = db
      .prepare(
        "INSERT INTO users (household_id, email, password_hash, name) VALUES (?, ?, ?, ?)"
      )
      .run(householdId, body.email, passwordHash, body.name);

    return reply.send({ id: Number(result.lastInsertRowid), name: body.name, email: body.email });
  });

  app.patch("/api/users/me/password", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const userId = req.session.get("userId") as number;
    const body = changeOwnPasswordSchema.parse(req.body);
    const db = getDb();

    const user = db
      .prepare("SELECT password_hash FROM users WHERE id = ? AND household_id = ?")
      .get(userId, householdId) as { password_hash: string } | undefined;
    if (!user || !(await verifyPassword(user.password_hash, body.currentPassword))) {
      return reply.code(401).send({ error: "invalid_current_password" });
    }

    const newHash = await hashPassword(body.newPassword);
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(newHash, userId);

    return reply.send({ ok: true });
  });

  // Lets one household member reset another's forgotten password -- there
  // is no email to send a reset link to, so this app's recovery path is "a
  // housemate who's still logged in can help you back in", not self-serve.
  app.patch<{ Params: { id: string } }>("/api/users/:id/password", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const userId = Number(req.params.id);
    const body = resetPasswordSchema.parse(req.body);
    const db = getDb();

    const newHash = await hashPassword(body.newPassword);
    const result = db
      .prepare("UPDATE users SET password_hash = ? WHERE id = ? AND household_id = ?")
      .run(newHash, userId, householdId);
    if (result.changes === 0) return reply.code(404).send({ error: "not_found" });

    return reply.send({ ok: true });
  });

  app.delete<{ Params: { id: string } }>("/api/users/:id", async (req, reply) => {
    const householdId = getHouseholdId(req);
    const userId = Number(req.params.id);
    const db = getDb();

    const count = db
      .prepare("SELECT COUNT(*) AS n FROM users WHERE household_id = ?")
      .get(householdId) as { n: number };
    if (count.n <= 1) return reply.code(400).send({ error: "last_user" });

    const currentUserId = req.session.get("userId");
    if (userId === currentUserId) return reply.code(400).send({ error: "cannot_delete_self" });

    const result = db
      .prepare("DELETE FROM users WHERE id = ? AND household_id = ?")
      .run(userId, householdId);
    if (result.changes === 0) return reply.code(404).send({ error: "not_found" });

    return reply.send({ ok: true });
  });
}
