#!/bin/zsh
# Double-click in Finder: builds + serves PengenTuberin on :8787 and opens it in your browser.
cd "$(dirname "$0")/.."
(sleep 3 && open "http://localhost:8787/") &
mise run serve
