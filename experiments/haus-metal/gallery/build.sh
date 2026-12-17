#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
gallery/check.sh
odin build gallery/shell -collection:gallery=gallery/kit -collection:feature=gallery/features -collection:registry=.build -build-mode:obj -no-entry-point -o:speed -out:.build/gallery.o
xcrun metal -c gallery/gallery.metal -o .build/gallery.air
xcrun metallib .build/gallery.air -o .build/gallery.metallib
xcrun swiftc -warnings-as-errors -O -swift-version 6 -import-objc-header gallery/bridge.h Sources/Gallery/*.swift .build/gallery.o -o .build/Gallery

app=".build/Haus Gallery.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
sed -e 's/>Lab</>Gallery</' -e 's/metal-lab/gallery/' -e 's/Haus Metal Lab/Haus Gallery/' info.plist > "$app/Contents/Info.plist"
cp ../../apps/computer/assets/AppIcon.icns "$app/Contents/Resources/"
plutil -insert CFBundleIconFile -string AppIcon "$app/Contents/Info.plist"
cp .build/Gallery "$app/Contents/MacOS/Gallery"
cp .build/gallery.metallib "$app/Contents/Resources/"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
gallery/fingerprint.sh > .build/gallery.sha256
