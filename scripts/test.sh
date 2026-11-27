#!/usr/bin/env bash
# Compila cada teste com esbuild e roda com o test runner do Node.
set -euo pipefail
ESBUILD="${ESBUILD:-$(command -v esbuild || echo /opt/npm-tools/node_modules/.bin/esbuild)}"
rm -rf .test-out && mkdir -p .test-out
files=("${@:-tests/*.test.ts}")
[ $# -eq 0 ] && files=(tests/*.test.ts)
for f in "${files[@]}"; do
  "$ESBUILD" "$f" --bundle --platform=node --format=esm --log-level=error --outfile=".test-out/$(basename "${f%.ts}").mjs"
done
node --test .test-out/*.mjs
