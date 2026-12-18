#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
output=.build
odin_flags=-o:speed
source_hash=$(gallery/fingerprint.sh)
if [[ ${1:-} == --preview ]]; then
  output=${2:?Missing preview build directory}
  odin_flags=-o:none
  gallery/check.sh --registry-only "$output"
else
  gallery/check.sh
fi
bash ../../scripts/check-native-layout.sh "$output/check-layout"
odin build gallery/shell -collection:kit=../../packages/haus-kit -collection:gallery=gallery -collection:feature=gallery/features -collection:registry="$output" -build-mode:obj -use-single-module -no-entry-point -vet -warnings-as-errors "$odin_flags" -out:"$output/gallery.o"
xcrun metal -c ../../packages/haus-kit/kit.metal -o "$output/kit.air"
xcrun metallib "$output/kit.air" -o "$output/kit.metallib"
swift=(-warnings-as-errors -whole-module-optimization -swift-version 6 -import-objc-header gallery/bridge.h "$output/story-id.swift" Sources/Gallery/*.swift ../../packages/haus-kit/Sources/HausKit/*.swift)
if [[ ${1:-} == --preview ]]; then
  # The Mac host is unchanged on most Odin or shader edits. Only relink it then.
  host="$(dirname "$output")/host"
  digest=$({ cat "$output/story-id.swift"; shasum -a 256 Sources/Gallery/*.swift ../../packages/haus-kit/Sources/HausKit/*.swift gallery/bridge.h ../../packages/haus-kit/Sources/Display/include/display.h "$0"; } | shasum -a 256)
  if [[ ! -f "$host.o" || ! -f "$host.sha256" || "$digest" != "$(cat "$host.sha256")" ]]; then
    xcrun swiftc "${swift[@]}" -Onone -c -o "$host.new.o"
    mv "$host.new.o" "$host.o"
    printf '%s\n' "$digest" > "$host.sha256"
  fi
  xcrun swiftc "$host.o" "$output/gallery.o" -o "$output/Gallery"
else
  xcrun swiftc "${swift[@]}" -O "$output/gallery.o" -o "$output/Gallery"
fi

app="$output/Haus Gallery.app"
# A partial publication must never inherit the previous build's signature.
: > "$output/gallery.sha256"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
sed -e 's/>Lab</>Gallery</' -e 's/metal-lab/gallery/' -e 's/Haus Metal Lab/Haus Gallery/' info.plist > "$app/Contents/Info.plist"
cp ../../apps/computer/assets/AppIcon.icns "$app/Contents/Resources/"
plutil -insert CFBundleIconFile -string AppIcon "$app/Contents/Info.plist"
# Register without activating. Only an explicit interactive launch asks for focus.
plutil -insert LSUIElement -bool true "$app/Contents/Info.plist"
cp "$output/Gallery" "$app/Contents/MacOS/Gallery"
cp "$output/kit.metallib" "$app/Contents/Resources/"
cp ../../apps/server/src/development/seed-avatars/{blippy.png,tiny.png,owner.jpg} "$app/Contents/Resources/"
cp ../../apps/server/src/development/seed-attachments/cove-avatar-experiment.png "$app/Contents/Resources/"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
if [[ "$source_hash" != "$(gallery/fingerprint.sh)" ]]; then
  # The watcher coalesces saves. A late save still needs a fresh build.
  if [[ ${1:-} == --preview ]]; then exit 76; fi
  echo "Sources changed during compilation. Run the build again."
  exit 1
fi
printf '%s\n' "$source_hash" > "$output/gallery.sha256"
