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
- Docker-deployable, ook als Home Assistant add-on (`config.yaml` in de repository-root)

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

`config.yaml` sits at the repository root (not in a subfolder) so this
repo can be added directly as a Home Assistant add-on repository --
Supervisor builds the image from the root `Dockerfile`, so there's no
published image to depend on. It also exposes port 8099 directly in
addition to Ingress, so the app has its own URL outside the Home Assistant
UI/login.

Install: in Home Assistant, **Instellingen → Add-ons → Add-on Store → ⋮
(rechtsboven) → Repositories**, plak de URL van deze GitHub-repo, **Add**.
Ververs de pagina; "kniep." verschijnt onderaan bij de lokale add-ons.
Installeren en starten -- er is niets te configureren.

Verified locally (no live Home Assistant instance, so not through
Supervisor's own install flow): building the image from this exact
Dockerfile/context, running it with the port/volume Supervisor would give
it and no `SESSION_SECRET`, data and login surviving a container restart,
and the production static file serving (manifest, icons, SPA fallback).

```bash
docker build -t kniep-addon:test .
docker run -p 8099:8099 -v kniep-data:/data kniep-addon:test
```

Not yet verified: an actual Supervisor install (via the Repositories URL,
or as a local add-on folder) and an aarch64 build (only the host
architecture was built here).

## Status

Project structure, SQLite schema + migraties, session-based auth (eerste
huishouden/gebruiker aanmaken), rekeningen en handmatige transacties
(toevoegen/bewerken/verwijderen) werken. Budget/Inzicht-schermen zijn nog
placeholders. Zie de implementatie-volgorde in `MASTERPROMPT.md` §16 voor de
vervolgstappen (budgetten, CSV-import, etc.).
