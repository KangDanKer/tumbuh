#!/bin/bash
set -e

echo "=== game.js parse ==="
node --check game/src/game.js && echo "game.js: OK" || { echo "game.js: FAIL"; exit 1; }

echo "=== world.js parse ==="
node --check game/src/world.js && echo "world.js: OK" || { echo "world.js: FAIL"; exit 1; }

echo "=== growth.js parse ==="
node --check game/src/growth.js && echo "growth.js: OK" || { echo "growth.js: FAIL"; exit 1; }

echo "=== presence check ==="

missing=()
check_file() {
  local file="$1"
  shift
  for token in "$@"; do
    if ! grep -Fq "$token" "$file"; then
      missing+=("$token")
    fi
  done
}

check_file game/src/world.js rainActive waterNear blightPercent blightNear pushBlight
check_file game/src/growth.js plantsMaturing anyWatered water wilt addPlot plotAt clear

if [ ${#missing[@]} -eq 0 ]; then
  echo "all expected symbols present"
else
  printf 'missing: %s\n' "${missing[*]}"
  exit 1
fi

if [ -n "${CI-}" ]; then
  echo "missing_count=0"
fi
