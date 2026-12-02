import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getDb, backupToFile, restoreFromFile } from "../db/index.js";
import { runMigrations } from "../db/migrate.js";
import { requireAuth, getHouseholdId } from "../lib/requireAuth.js";

const SQLITE_MAGIC = "SQLite format 3\u0000";

const restoreSchema = z.object({
  fileBase64: z.string().min(1),
});

export async function backupRoutes(app: FastifyInstance): Promise<void> {
  app.addHook("preHandler", requireAuth);

  app.get("/api/backup/download", async (req, reply) => {
    const dir = mkdtempSync(join(tmpdir(), "kniep-backup-"));
    const file = join(dir, "backup.sqlite");
    try {
      backupToFile(file);
      const buffer = readFileSync(file);
      const stamp = new Date().toISOString().slice(0, 10);
      reply
        .header("Content-Type", "application/octet-stream")
        .header("Content-Disposition", `attachment; filename="kniep-backup-${stamp}.sqlite"`);
      return reply.send(buffer);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  app.post("/api/backup/restore", async (req, reply) => {
    const body = restoreSchema.parse(req.body);
    const buffer = Buffer.from(body.fileBase64, "base64");

    if (buffer.length < 16 || buffer.toString("latin1", 0, 16) !== SQLITE_MAGIC) {
      return reply.code(400).send({ error: "not_a_sqlite_file" });
    }

    const dir = mkdtempSync(join(tmpdir(), "kniep-restore-"));
    const file = join(dir, "upload.sqlite");
    try {
      writeFileSync(file, buffer);
      restoreFromFile(file);
      runMigrations();
    } catch (err) {
      return reply.code(400).send({ error: err instanceof Error ? err.message : "restore_failed" });
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }

    // The restored database may not contain this session's user/household
    // at all (it's a snapshot from some other point in time), so there's
    // no safe way to keep the session alive -- the user logs in again
    // against whatever the restored file actually contains.
    await req.session.destroy();
    return reply.send({ ok: true });
  });

  app.get("/api/export/transactions.csv", async (req, reply) => {
    const db = getDb();
    const householdId = getHouseholdId(req);
    const rows = db
      .prepare(
        `SELECT t.date, a.name AS account_name, t.type,
                COALESCE(c.name, '') AS category_name,
                t.amount_cents, COALESCE(t.description, '') AS description
         FROM transactions t
         JOIN accounts a ON a.id = t.account_id
         LEFT JOIN categories c ON c.id = t.category_id
         WHERE t.household_id = ?
         ORDER BY t.date, t.id`
      )
      .all(householdId) as unknown as {
      date: string;
      account_name: string;
      type: string;
      category_name: string;
      amount_cents: number;
      description: string;
    }[];

    function csvField(value: string): string {
      if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
      return value;
    }

    const header = ["Datum", "Rekening", "Soort", "Categorie", "Bedrag", "Omschrijving"];
    const lines = [header.join(",")];
    for (const r of rows) {
      const amount = (r.amount_cents / 100).toFixed(2);
      lines.push(
        [r.date, r.account_name, r.type, r.category_name, amount, r.description]
          .map(csvField)
          .join(",")
      );
    }

    reply
      .header("Content-Type", "text/csv; charset=utf-8")
      .header("Content-Disposition", 'attachment; filename="kniep-transacties.csv"');
    return reply.send(lines.join("\n"));
  });
}
