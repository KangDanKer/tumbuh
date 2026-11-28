#!/bin/bash
set -e

echo "=== game.js parse ==="
node --check game/src/game.js && echo "game.js: OK" || echo "game.js: FAIL"

echo "=== world.js parse ==="
node --check game/src/world.js && echo "world.js: OK" || echo "world.js: FAIL"

echo "=== growth.js parse ==="
node --check game/src/growth.js && echo "growth.js: OK" || echo "growth.js: FAIL"

echo "=== presence check ==="

check() {
  local file="$1"
  local token="$2"
  if grep -Fq "$token" "$file"; then
    >&2 true
  else
    >&2 false
  fi
}

missing=()
add_if_missing() {
  if ! grep -Fq "$2" "$1"; then
    missing+=("$2")
  fi
}

add_if_missing game/src/world.js rainActive
add_if_missing game/src/world.js waterNear
add_if_missing game/src/world.js blightPercent
add_if_missing game/src/world.js blightNear
add_if_missing game/src/world.js pushBlight

add_if_missing game/src/growth.js plantsMaturing
add_if_missing game/src/growth.js anyWatered
add_if_missing game/src/growth.js water
add_if_missing game/src/growth.js wilt
add_if_missing game/src/growth.js addPlot
add_if_missing game/src/growth.js plotAt
add_if_missing game/src/growth.js clear

if [ ${#missing[@]} -eq 0 ]; then
  echo "all expected symbols present"
else
  echo "missing: ${missing[*]}"
fi
