#!/bin/bash
# Builds the web version: upstream CTR Turbocharged source + our patches, compiled with Emscripten.
# usage: ./build.sh OUT_DIR    (needs emsdk activated: emcc/emcmake on PATH, plus cmake and ninja)
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
out=$(realpath -m "${1:-$here/site}")
src=${CTR_SRC:-$here/.build/src}
bld=${CTR_BUILD:-$here/.build/web}
rm -rf "$src"
git init -q "$src"
git -C "$src" remote add origin https://github.com/SgtBilko76/CTR-Turbocharged-VR.git
git -C "$src" fetch -q --depth 1 origin "$(cat "$here/UPSTREAM_COMMIT")"
git -C "$src" checkout -q FETCH_HEAD
for p in "$here"/patches/*.patch; do git -C "$src" apply --whitespace=nowarn "$p"; done
emcmake cmake -S "$src" -B "$bld" -G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_TESTING=OFF
cmake --build "$bld"
rm -rf "$out"; mkdir -p "$out"
cp "$bld/ctr-native.html" "$out/index.html"
cp "$bld"/ctr-native.{js,wasm,data} "$bld/LICENSE" "$bld/THIRD_PARTY_NOTICES.md" "$out/"
cp -r "$bld/licenses" "$out/licenses"
mkdir -p "$out/assets"; cp -r "$bld/assets/fonts" "$out/assets/fonts"
touch "$out/.nojekyll"
echo "built $out"
