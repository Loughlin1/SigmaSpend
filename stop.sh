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

# Ask politely first (SIGTERM) so the backend can shut down cleanly: it backs up the
# database as it stops. Only force-kill (SIGKILL) whatever is still running after that.
GRACE_SECONDS=15

# Only the process serving the port (LISTEN). Without -sTCP:LISTEN, lsof also lists
# clients connected to it, such as browser tabs, which must never be killed.
listeners() { lsof -ti tcp:"$1" -sTCP:LISTEN 2>/dev/null; }

for PORT in $BACKEND_PORT $FRONTEND_PORT; do
    PIDS=$(listeners $PORT)
    if [[ -z "$PIDS" ]]; then
        echo "  Port $PORT is already free."
        continue
    fi

    echo "$PIDS" | xargs kill -TERM 2>/dev/null
    for _ in $(seq 1 $GRACE_SECONDS); do
        [[ -z "$(listeners $PORT)" ]] && break
        sleep 1
    done

    LEFT=$(listeners $PORT)
    if [[ -n "$LEFT" ]]; then
        echo "$LEFT" | xargs kill -9 2>/dev/null \
            && echo "  Force-stopped processes on port $PORT (they didn't stop within ${GRACE_SECONDS}s)." \
            || echo "  Error: Could not stop processes on port $PORT."
    else
        echo "  Stopped processes on port $PORT."
    fi
done

echo "SigmaSpend stopped."
