import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify from "fastify";
import fastifyCookie from "@fastify/cookie";
import fastifySession from "@fastify/session";
import fastifyStatic from "@fastify/static";
import { runMigrations } from "./db/migrate.js";
import { authRoutes } from "./routes/auth.js";
import { usersRoutes } from "./routes/users.js";
import { accountsRoutes } from "./routes/accounts.js";
import { categoriesRoutes } from "./routes/categories.js";
import { transactionsRoutes } from "./routes/transactions.js";
import { budgetRoutes } from "./routes/budget.js";
import { dashboardRoutes } from "./routes/dashboard.js";
import { importRoutes } from "./routes/import.js";
import { rulesRoutes } from "./routes/rules.js";
import { plannedItemsRoutes } from "./routes/plannedItems.js";
import { insightsRoutes } from "./routes/insights.js";
import { backupRoutes } from "./routes/backup.js";
import { getOrCreateSessionSecret } from "./lib/sessionSecret.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const clientDist = join(__dirname, "..", "client");

async function main(): Promise<void> {
  const sessionSecret = getOrCreateSessionSecret();
  runMigrations();

  // 25MB covers a base64-encoded database-backup upload with headroom for
  // this hobby app's data size, on top of the CSV-import payloads above.
  const app = Fastify({ logger: true, bodyLimit: 25 * 1024 * 1024 });

  await app.register(fastifyCookie);
  await app.register(fastifySession, {
    secret: sessionSecret,
    cookie: {
      // This process always serves plain HTTP itself -- any HTTPS is
      // terminated by a reverse proxy in front of it (Home Assistant
      // Ingress, say). A `secure` cookie would never reach the browser
      // over that internal plain-HTTP hop, breaking login outright.
      secure: false,
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24 * 30,
    },
  });

  app.get("/api/health", async () => ({ ok: true }));
  await app.register(authRoutes);
  await app.register(usersRoutes);
  await app.register(accountsRoutes);
  await app.register(categoriesRoutes);
  await app.register(transactionsRoutes);
  await app.register(budgetRoutes);
  await app.register(dashboardRoutes);
  await app.register(importRoutes);
  await app.register(rulesRoutes);
  await app.register(plannedItemsRoutes);
  await app.register(insightsRoutes);
  await app.register(backupRoutes);

  // Serve the built frontend in production; in dev, Vite serves it separately.
  if (process.env.NODE_ENV === "production") {
    await app.register(fastifyStatic, { root: clientDist });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith("/api/")) {
        return reply.code(404).send({ error: "not_found" });
      }
      return reply.sendFile("index.html");
    });
  }

  const port = Number(process.env.PORT ?? 8099);
  await app.listen({ port, host: "0.0.0.0" });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
