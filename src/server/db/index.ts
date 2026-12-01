import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync } from "node:fs";

let db: DatabaseSync | undefined;

export function getDb(): DatabaseSync {
  if (db) return db;

  const dataDir =
    process.env.DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "data");
  mkdirSync(dataDir, { recursive: true });

  db = new DatabaseSync(join(dataDir, "budget.sqlite"));
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  return db;
}

export function runInTransaction<T>(fn: () => T): T {
  const database = getDb();
  database.exec("BEGIN");
  try {
    const result = fn();
    database.exec("COMMIT");
    return result;
  } catch (err) {
    database.exec("ROLLBACK");
    throw err;
  }
}
