#!/bin/sh
# Rebuild the models (needs Blender and Node): sh 3d/tools/build.sh
set -e
cd "$(dirname "$0")"
[ -d node_modules ] || npm install --silent
blender -b -P ../blender/build.py 2>&1 | grep -E "TOTAL|Error" 
node pack.mjs
npx esbuild engine.js --bundle --minify --format=esm --outfile=../vendor/engine.js --log-level=warning
