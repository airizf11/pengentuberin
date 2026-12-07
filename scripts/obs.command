#!/bin/zsh
# Double-click in Finder: starts PengenTuberin on :8787, then opens OBS.
# Keep this window open while streaming — close it (or press Ctrl+C) to stop the server.
cd "$(dirname "$0")/.."
PORT=8787

open_obs() {
  # --enable-media-stream is only needed for the "Browser mic" audio source
  open -a OBS --args --enable-media-stream
  echo "OBS Browser Source URL: use the Copy button in the panel (http://localhost:$PORT/)"
}

if curl -s -o /dev/null "http://localhost:$PORT/"; then
  echo "PengenTuberin is already running on http://localhost:$PORT"
  open_obs
  exit 0
fi

stop_server() {
  lsof -ti tcp:$PORT -sTCP:LISTEN | xargs kill 2>/dev/null
  [[ -n "$SERVER_PID" ]] && kill "$SERVER_PID" 2>/dev/null
  echo "\nPengenTuberin server stopped."
}
trap stop_server EXIT INT TERM HUP

echo "Building and starting PengenTuberin…"
mise run serve &
SERVER_PID=$!
for i in {1..120}; do curl -s -o /dev/null "http://localhost:$PORT/" && break; sleep 0.5; done
echo "\nPengenTuberin running on http://localhost:$PORT — close this window or press Ctrl+C to stop."
open_obs
wait $SERVER_PID
