#!/usr/bin/env bash
# Assembles the publishable site in _site/ from site/, the firmware screenshots and the WASM build.
set -euo pipefail
cd "$(dirname "$0")/.."
rm -rf _site
cp -r site _site
rm -rf _site/test
mkdir -p _site/img/screens _site/wasm
node scripts/shrink-screens.mjs firmware/docs/screens _site/img/screens
if [ -f firmware/web/build/device.mjs ]; then
  cp firmware/web/build/device.mjs firmware/web/build/device.wasm _site/wasm/
else
  echo "warning: firmware/web/build missing (run make -C firmware/web); the 3D tab will not work" >&2
fi
BUILD_ID="$(git rev-parse --short HEAD 2>/dev/null || date +%s)-$(date +%s)"
sed -i.bak "s/__BUILD_ID__/${BUILD_ID}/" _site/sw.js && rm _site/sw.js.bak
echo "built _site (BUILD_ID ${BUILD_ID})"
