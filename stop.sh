#!/bin/bash
# SigmaSpend shutdown script

# Production is off-limits to Claude Code (it sets CLAUDECODE=1). See CLAUDE.md.
if [[ -n "$CLAUDECODE" ]]; then
    echo "Refusing to stop production SigmaSpend from Claude Code. Ask the user to run it." >&2
    exit 1
fi

BACKEND_PORT=8100
FRONTEND_PORT=8101

echo "Stopping SigmaSpend..."

for PORT in $BACKEND_PORT $FRONTEND_PORT; do
    PIDS=$(lsof -ti tcp:$PORT 2>/dev/null)
    if [[ -n "$PIDS" ]]; then
        echo "$PIDS" | xargs kill -9 2>/dev/null && echo "  Stopped processes on port $PORT." || echo "  Error: Could not stop processes on port $PORT."
    else
        echo "  Port $PORT is already free."
    fi
done

echo "SigmaSpend stopped."
