#!/bin/zsh
# Double-click in Finder: builds + serves PengenTuberin on :8787 (if not running)
# and opens OBS with microphone access for browser sources.
cd "$(dirname "$0")/.."
if ! curl -s -o /dev/null http://localhost:8787/; then
  mise run serve > /tmp/pengentuberin.log 2>&1 &
  for i in {1..30}; do curl -s -o /dev/null http://localhost:8787/ && break; sleep 0.5; done
  echo "PengenTuberin running on http://localhost:8787"
else
  echo "PengenTuberin already running on http://localhost:8787"
fi
echo "OBS Browser Source URL: http://localhost:8787/?obs"
open -a OBS --args --enable-media-stream
