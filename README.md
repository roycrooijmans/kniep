# kniep.

**Grip op de knip.**

Persoonlijk huishoudbudget-tool, een project van prutswerk. Zie `MASTERPROMPT.md`
en `BRANDING.md` voor de volledige requirements en huisstijl.

**Keep it simple, but smart.**

## Stack

- Node.js (≥24) + TypeScript, single process (Fastify API + served React frontend)
- SQLite via Node's built-in `node:sqlite` (no native dependency), amounts stored as integer eurocenten
- React + Vite + Tailwind, mobile-first, Nederlandse interface
- Session-based auth (argon2 wachtwoord-hashing)
- Docker-deployable, ook als Home Assistant add-on (zie `ha-addon/`)

## Development

```bash
npm install
cp .env.example .env
# vul SESSION_SECRET in .env (openssl rand -hex 32)
```

Backend en frontend draaien als twee dev-processen:

```bash
npm run dev:server
```
```bash
npm run dev:client
```

De frontend (Vite, meestal op :5173) proxyt `/api` naar de backend op :8099.

`dev:server` draait zonder `--watch`: `tsx watch` deed de native
`better-sqlite3`-addon crashen bij module-teardown, wat ook de aanleiding was
om over te stappen op het ingebouwde `node:sqlite` (geen native dependency
meer). Herstart de backend handmatig na een wijziging.

## Build & run (production)

```bash
npm run build
SESSION_SECRET=... NODE_ENV=production npm start
```

## Docker

```bash
docker build -t prutswerk/kniep .
docker run -p 8099:8099 -v $(pwd)/data:/data -e SESSION_SECRET=... prutswerk/kniep
```

## Status

Project structure, SQLite schema + migraties, session-based auth (eerste
huishouden/gebruiker aanmaken), rekeningen en handmatige transacties
(toevoegen/bewerken/verwijderen) werken. Budget/Inzicht-schermen zijn nog
placeholders. Zie de implementatie-volgorde in `MASTERPROMPT.md` §16 voor de
vervolgstappen (budgetten, CSV-import, etc.).
