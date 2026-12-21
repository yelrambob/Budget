#!/bin/sh
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Download the LTS version from https://nodejs.org, then run this again."
  exit 1
fi
PORT="${PORT:-3000}"
BUDGET_QUIT=1
export PORT BUDGET_QUIT
echo "Budget is running at http://localhost:$PORT  (Ctrl+C to stop)"
( sleep 1; (open "http://localhost:$PORT" || xdg-open "http://localhost:$PORT") >/dev/null 2>&1 ) &
exec node --disable-warning=ExperimentalWarning build
