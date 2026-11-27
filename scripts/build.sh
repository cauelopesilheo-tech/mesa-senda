#!/usr/bin/env bash
# Gera dist/ para o GitHub Pages. EXTERNAL=1 só confere o empacotamento sem os pacotes instalados.
set -euo pipefail
ESBUILD="${ESBUILD:-$(command -v esbuild || ls node_modules/.bin/esbuild 2>/dev/null || echo /opt/npm-tools/node_modules/.bin/esbuild)}"
ext=()
[ "${EXTERNAL:-0}" = 1 ] && ext=(--external:@owlbear-rodeo/sdk --external:@supabase/supabase-js)
rm -rf dist && mkdir -p dist/assets
"$ESBUILD" src/main.ts --bundle --format=esm --minify --target=es2020 "${ext[@]}" --outfile=dist/assets/main.js
for page in auth-callback; do
  [ -f "src/auth/callback.ts" ] && [ "$page" = auth-callback ] && "$ESBUILD" src/auth/callback.ts --bundle --format=esm --minify --target=es2020 "${ext[@]}" --outfile=dist/assets/callback.js
  [ -f "$page.html" ] && cp "$page.html" dist/
done
cp index.html dist/ && cp -r public/. dist/
echo "dist pronto: $(ls dist | tr '\n' ' ')"
