#!/usr/bin/env bash
set -euo pipefail
export PYTHONUNBUFFERED=1
export HOST=0.0.0.0
export PORT=8097
cd frontend
exec npm run dev -- --host 0.0.0.0 --port 8097 --strictPort
