import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { resolveDataDir } from "../db/index.js";

// Home Assistant's Supervisor gives an add-on no way to set an arbitrary
// env var without a dedicated options/schema entry in config.yaml, and
// requiring that extra setup step would work against "straightforward
// installation instructions" (masterprompt section 12). So: an explicit
// SESSION_SECRET env var still wins for anyone who sets one (plain Docker,
// docker-compose), but otherwise a secret is generated once and persisted
// alongside the database, so sessions survive container restarts.
export function getOrCreateSessionSecret(): string {
  const fromEnv = process.env.SESSION_SECRET;
  if (fromEnv && fromEnv.length >= 32) return fromEnv;

  const path = join(resolveDataDir(), "session_secret");
  if (existsSync(path)) {
    const existing = readFileSync(path, "utf-8").trim();
    if (existing.length >= 32) return existing;
  }

  const generated = randomBytes(32).toString("hex");
  writeFileSync(path, generated, { mode: 0o600 });
  return generated;
}
