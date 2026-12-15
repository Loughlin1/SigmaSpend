# SigmaSpend — top-level task runner.
# Backend tasks are delegated to backend/Makefile; frontend tasks to npm.

SHELL := /bin/bash

BACKEND  := backend
FRONTEND := frontend
LOGS     := run_logs

BACKEND_PORT  := 8100
FRONTEND_PORT := 8101
DEV_PORT      := 5173

# Load nvm if present so npm resolves the same way start.sh does.
NVM_INIT := export NVM_DIR="$${NVM_DIR:-$$HOME/.nvm}"; [[ -s "$$NVM_DIR/nvm.sh" ]] && source "$$NVM_DIR/nvm.sh";
NPM      := $(NVM_INIT) npm --prefix $(FRONTEND)

.DEFAULT_GOAL := help

# Refuse production targets when invoked by Claude Code (it sets CLAUDECODE=1).
# Claude must only run SigmaSpend in dev mode; see CLAUDE.md.
define NO_CLAUDE_PROD
	@if [ -n "$$CLAUDECODE" ]; then \
		echo "Refusing '$@': production targets are off-limits to Claude Code. Use the dev targets."; \
		exit 1; \
	fi
endef

.PHONY: help install install-backend install-frontend \
        dev dev-backend dev-frontend \
        start stop restart status logs \
        test test-backend test-frontend lint \
        migrate-dev migrate-prod clean

help:
	@echo "SigmaSpend"
	@echo ""
	@echo "Setup:"
	@echo "  make install          Install backend (.venv) and frontend (node_modules) deps"
	@echo ""
	@echo "Development (http://localhost:$(DEV_PORT)):"
	@echo "  make dev              Run dev backend + Vite dev server together (Ctrl-C stops both)"
	@echo "  make dev-backend      Run only the dev backend (live reload, port $(BACKEND_PORT))"
	@echo "  make dev-frontend     Run only the Vite dev server (port $(DEV_PORT))"
	@echo "  make migrate-dev      Apply Alembic migrations to the dev DB"
	@echo ""
	@echo "Production (http://localhost:$(FRONTEND_PORT)):"
	@echo "  make start            Build frontend and start prod daemons (start.sh)"
	@echo "  make stop             Stop prod daemons (stop.sh)"
	@echo "  make restart          stop + start"
	@echo "  make status           Show what is listening on SigmaSpend ports"
	@echo "  make logs             Tail run_logs/backend.log and frontend.log"
	@echo "  make migrate-prod     Apply Alembic migrations to the prod DB"
	@echo ""
	@echo "Quality:"
	@echo "  make test             Run backend (pytest) and frontend (vitest) tests"
	@echo "  make test-backend     Run backend tests only"
	@echo "  make test-frontend    Run frontend tests only"
	@echo "  make lint             Run ESLint on the frontend"
	@echo "  make clean            Remove backend caches"

# ---------------------------------------------------------------------------
# Setup
# ---------------------------------------------------------------------------

install: install-backend install-frontend

install-backend:
	$(MAKE) -C $(BACKEND) install

install-frontend:
	@$(NPM) install

# ---------------------------------------------------------------------------
# Development
# ---------------------------------------------------------------------------

dev:
	@if lsof -ti tcp:$(BACKEND_PORT) -sTCP:LISTEN >/dev/null 2>&1; then \
		echo "Port $(BACKEND_PORT) is in use (prod daemon running?). Run 'make stop' first."; \
		exit 1; \
	fi
	@trap 'kill 0' INT TERM EXIT; \
	$(MAKE) -C $(BACKEND) run-dev & \
	$(NPM) run dev & \
	wait

dev-backend:
	$(MAKE) -C $(BACKEND) run-dev

dev-frontend:
	@$(NPM) run dev

migrate-dev:
	$(MAKE) -C $(BACKEND) migrate-dev

# ---------------------------------------------------------------------------
# Production
# ---------------------------------------------------------------------------

start:
	$(NO_CLAUDE_PROD)
	@bash start.sh

stop:
	$(NO_CLAUDE_PROD)
	@bash stop.sh

restart:
	$(NO_CLAUDE_PROD)
	@$(MAKE) stop
	@$(MAKE) start

status:
	@for port in $(BACKEND_PORT) $(FRONTEND_PORT) $(DEV_PORT); do \
		pid=$$(lsof -ti tcp:$$port -sTCP:LISTEN 2>/dev/null | tr '\n' ' '); \
		if [[ -n "$$pid" ]]; then echo "  :$$port  running (PID $$pid)"; \
		else echo "  :$$port  free"; fi; \
	done

logs:
	@mkdir -p $(LOGS) && touch $(LOGS)/backend.log $(LOGS)/frontend.log
	tail -f $(LOGS)/backend.log $(LOGS)/frontend.log

migrate-prod:
	$(NO_CLAUDE_PROD)
	$(MAKE) -C $(BACKEND) migrate-prod

# ---------------------------------------------------------------------------
# Quality
# ---------------------------------------------------------------------------

test: test-backend test-frontend

test-backend:
	$(MAKE) -C $(BACKEND) test

test-frontend:
	@$(NPM) test

lint:
	@$(NPM) run lint

clean:
	$(MAKE) -C $(BACKEND) clean
