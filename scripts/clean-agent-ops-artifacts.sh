#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

TARGETS=(
  "agent-ops/.tmp"
  "agent-ops/tmp"
  "agent-ops/logs"
  "agent-ops/test-output"
  "agent-ops/.cache"
)

for target in "${TARGETS[@]}"; do
  if [[ -e "${target}" ]]; then
    rm -rf "${target}"
    echo "[clean] removed ${target}"
  fi
done

echo "[clean] agent-ops artifacts cleaned"
