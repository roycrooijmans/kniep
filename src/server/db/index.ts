import { DatabaseSync } from "node:sqlite";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";

let db: DatabaseSync | undefined;
let dbPath: string | undefined;

export function resolveDataDir(): string {
  const dataDir =
    process.env.DATA_DIR ?? join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "data");
  mkdirSync(dataDir, { recursive: true });
  return dataDir;
}

function resolveDbPath(): string {
  return join(resolveDataDir(), "budget.sqlite");
}

export function getDb(): DatabaseSync {
  if (db) return db;

  dbPath = resolveDbPath();
  db = new DatabaseSync(dbPath);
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

// VACUUM INTO produces a single consistent snapshot file regardless of
// what's currently sitting in the WAL -- a plain file copy of budget.sqlite
// could miss not-yet-checkpointed writes.
export function backupToFile(destPath: string): void {
  const database = getDb();
  database.exec(`VACUUM INTO '${destPath.replace(/'/g, "''")}'`);
}

// Swaps the on-disk database file for an uploaded one, byte for byte,
// instead of copying rows table-by-table -- simplest possible correctness
// for a single-file SQLite database. The current file is kept alongside
// until the new one has been opened and sanity-checked, and restored on
// any failure.
export function restoreFromFile(sourcePath: string): void {
  if (!dbPath || !db) throw new Error("db_not_initialized");

  db.exec("PRAGMA wal_checkpoint(FULL)");
  db.close();
  db = undefined;

  const safetyCopyPath = `${dbPath}.before-restore`;
  copyFileSync(dbPath, safetyCopyPath);
  rmSync(`${dbPath}-wal`, { force: true });
  rmSync(`${dbPath}-shm`, { force: true });

  try {
    copyFileSync(sourcePath, dbPath);
    const restored = getDb();
    restored.prepare("SELECT id FROM households LIMIT 1").get();
  } catch (err) {
    (db as DatabaseSync | undefined)?.close();
    db = undefined;
    copyFileSync(safetyCopyPath, dbPath);
    getDb();
    throw err;
  } finally {
    rmSync(safetyCopyPath, { force: true });
  }
}
