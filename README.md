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
```

`SESSION_SECRET` in `.env` is optional: zonder wordt er automatisch een
gegenereerd en opgeslagen in `DATA_DIR/session_secret` (handig voor de
Home Assistant add-on, die geen eigen env vars kan meegeven). Zet 'm zelf
alleen als je een vaste waarde wilt.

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
NODE_ENV=production npm start
```

## Docker

```bash
docker build -t prutswerk/kniep .
docker run -p 8099:8099 -v $(pwd)/data:/data prutswerk/kniep
```

## Home Assistant add-on

`ha-addon/` wraps the image above for Supervisor: its `Dockerfile` does
`FROM ghcr.io/prutswerk/kniep:latest`, so it needs that image to exist,
either locally (build the root `Dockerfile` with that exact tag first) or,
for a real install, published to a registry -- there's no CI pipeline for
that yet. `ha-addon/config.yaml` exposes port 8099 directly in addition to
Ingress, so the app has its own URL outside the Home Assistant UI/login.

Verified locally (no live Home Assistant instance, so not through
Supervisor's own install flow): building both images in sequence, running
the add-on image with the port/volume Supervisor would give it and no
`SESSION_SECRET`, data and login surviving a container restart, and the
production static file serving (manifest, icons, SPA fallback).

```bash
docker build -t ghcr.io/prutswerk/kniep:latest .
docker build -t kniep-addon:test ha-addon/
docker run -p 8099:8099 -v kniep-data:/data kniep-addon:test
```

Not yet verified: an actual Supervisor install (local add-on or custom
repository), an aarch64 build (only the host architecture was built here),
and publishing the image to a registry Supervisor can pull from.

## Status

Project structure, SQLite schema + migraties, session-based auth (eerste
huishouden/gebruiker aanmaken), rekeningen en handmatige transacties
(toevoegen/bewerken/verwijderen) werken. Budget/Inzicht-schermen zijn nog
placeholders. Zie de implementatie-volgorde in `MASTERPROMPT.md` §16 voor de
vervolgstappen (budgetten, CSV-import, etc.).
