#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ " $* " == *" --local "* ]]; then
  port=$(dev-port)
  export HAUS_LAB_PORT=$((port + 3))
fi
exec .build/release/Lab "$@"
