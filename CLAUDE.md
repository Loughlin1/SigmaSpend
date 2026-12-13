# SigmaSpend — instructions for Claude

## Dev instance only. Never touch production.

The user runs SigmaSpend in production on this same machine as their live finance app,
holding real, confidential data. Claude must only run, test and debug the **dev** instance.

**Allowed (dev):**

| Command | What it does |
|---|---|
| `make dev` | Dev backend (`APP_ENV=development`, port 8100, live reload) + Vite dev server (port 5173) |
| `make dev-backend` / `make dev-frontend` | Either half on its own |
| `make migrate-dev` | Alembic migrations on the dev DB (`backend/dev_data/`) |
| `make test`, `make test-backend`, `make test-frontend`, `make lint` | Tests and lint |
| `make status` | See what's listening on 8100 / 8101 / 5173 |

View work in progress only at the Vite dev server, http://localhost:5173.

**Never (production):**

- `start.sh`, `stop.sh`, or the `sigmaspend` / `sigmaspend-stop` aliases
- `make start`, `make stop`, `make restart`, `make migrate-prod`
- `make run-prod`, `make migrate-prod`, `make db-reset-prod` in `backend/`
- `npm run build` or `npm run preview` (or `vite build` / `vite preview`): build overwrites
  `frontend/dist`, which the prod frontend on port 8101 serves
- Anything with `APP_ENV=production`, or anything that reads or writes the prod data folder
  (`~/SecureDocuments/SigmaSpend`)
- Killing processes on ports 8100 or 8101 by port. Stop only processes you started, by their task or process id.

**If port 8100 is taken** (the prod daemon is running), `make dev` refuses to start.
Don't work around it. Ask the user to stop production themselves (`make stop` or `sigmaspend-stop`),
and remind them to restart it (`make start` or `sigmaspend`) when you're done.

If a task seems to need production (a prod migration, a release build), stop and ask the user to run it.

## Guardrails that enforce this

- `.claude/hooks/block-prod.sh`: a PreToolUse hook on Bash (in `.claude/settings.json`) that
  blocks the commands above. Don't edit, disable or bypass it.
- Prod targets in `Makefile` and `backend/Makefile`, plus `start.sh` and `stop.sh`, refuse to run
  when `CLAUDECODE` is set (Claude Code sets it). Don't unset it.

The hook matches on command text, so it can also block harmless commands that merely mention
these names (e.g. a script that writes a file containing `start.sh`). Use the Edit/Write tools
for such file changes instead of trying to slip past the hook.
