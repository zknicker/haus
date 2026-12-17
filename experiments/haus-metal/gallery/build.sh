#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
gallery/check.sh
odin build gallery/shell -collection:kit=../../packages/haus-kit -collection:gallery=gallery -collection:feature=gallery/features -collection:registry=.build -build-mode:obj -no-entry-point -vet -warnings-as-errors -o:speed -out:.build/gallery.o
xcrun metal -c ../../packages/haus-kit/kit.metal -o .build/kit.air
xcrun metallib .build/kit.air -o .build/kit.metallib
xcrun swiftc -warnings-as-errors -whole-module-optimization -O -swift-version 6 -import-objc-header gallery/bridge.h Sources/Gallery/*.swift ../../packages/haus-kit/Sources/HausKit/*.swift .build/gallery.o -o .build/Gallery

app=".build/Haus Gallery.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
sed -e 's/>Lab</>Gallery</' -e 's/metal-lab/gallery/' -e 's/Haus Metal Lab/Haus Gallery/' info.plist > "$app/Contents/Info.plist"
cp ../../apps/computer/assets/AppIcon.icns "$app/Contents/Resources/"
plutil -insert CFBundleIconFile -string AppIcon "$app/Contents/Info.plist"
cp .build/Gallery "$app/Contents/MacOS/Gallery"
cp .build/kit.metallib "$app/Contents/Resources/"
cp ../../apps/server/src/development/seed-avatars/{blippy.png,tiny.png,owner.jpg} "$app/Contents/Resources/"
cp ../../apps/server/src/development/seed-attachments/cove-avatar-experiment.png "$app/Contents/Resources/"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
gallery/fingerprint.sh > .build/gallery.sha256
