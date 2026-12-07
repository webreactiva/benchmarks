#!/usr/bin/env bash
# Arranca el servidor (build previo) y lanza la prueba de humo.
# Uso: BASE=http://127.0.0.1:3000 bash scripts/smoke.sh [start|check]
set -euo pipefail
cd "$(dirname "$0")/.."
mode="${1:-check}"
if [[ "$mode" == "start" ]]; then
  : "${BASE:=http://127.0.0.1:3000}"
  exec node dist/index.js
fi
exec python3 scripts/smoke.py
