#!/bin/zsh
# Double-click in Finder: stops the PengenTuberin server on :8787 (however it was started).
PIDS=$(lsof -ti tcp:8787 -sTCP:LISTEN)
if [[ -z "$PIDS" ]]; then
  echo "PengenTuberin is not running."
else
  echo "$PIDS" | xargs kill && echo "PengenTuberin server stopped."
fi
