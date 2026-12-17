#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p .build
odin build engine -build-mode:static -out:.build/libhaus.a -o:speed
xcrun metal -c surface.metal -o .build/surface.air
xcrun metallib .build/surface.air -o .build/surface.metallib
swift build -c release -Xlinker "$PWD/.build/libhaus.a"

bundle=".build/Haus Metal Lab.app"
mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
cp info.plist "$bundle/Contents/Info.plist"
cp .build/release/Lab "$bundle/Contents/MacOS/Lab"
cp .build/surface.metallib "$bundle/Contents/Resources/"
codesign --force --sign - "$bundle"
