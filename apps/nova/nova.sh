#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
kit=../../packages/haus-kit
app=".build/Haus Nova.app"
mode=${1:-open}
case "$mode" in
  open|check|build) ;;
  compare)
    case "${2:-}" in
      chat.all) journey='chat\.all$' ;;
      shell.sidebar) journey='shell\.sidebar$' ;;
      shell.tabs) journey='shell\.tabs$' ;;
      shell.panes) journey='shell\.panes$' ;;
      *) echo "Available comparisons: chat.all, shell.sidebar, shell.tabs, shell.panes" >&2; exit 2 ;;
    esac ;;
  *) echo "Usage: ./nova.sh [open|check|build|compare <journey>]" >&2; exit 2 ;;
esac
mkdir -p .build
flags=(-no-entry-point -vet -warnings-as-errors "-collection:kit=$kit")
for feature in features/*/; do odin check "$feature" "${flags[@]}"; done
odin build shell "${flags[@]}" -collection:feature=features -build-mode:obj -o:speed -out:.build/scene.o
# SwiftPM tracks linker arguments. Include the object digest so Odin-only edits relink.
object="$PWD/.build/$(shasum -a 256 .build/scene.o | cut -d ' ' -f 1).o"
mv .build/scene.o "$object"
swift_flags=(-Xswiftc -warnings-as-errors -Xlinker "$object")
swift build -c release "${swift_flags[@]}"
if [[ $mode == check ]]; then swift test "${swift_flags[@]}"; fi
xcrun metal -c "$kit/kit.metal" -o .build/kit.air
xcrun metallib .build/kit.air -o .build/kit.metallib
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp info.plist "$app/Contents/Info.plist"
plutil -insert HausServerPort -integer "$(dev-port 3)" "$app/Contents/Info.plist"
cp ../computer/assets/AppIcon.icns .build/kit.metallib "$app/Contents/Resources/"
cp .build/release/Nova "$app/Contents/MacOS/"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
case "$mode" in
  open) exec open "$app" ;;
  compare)
    NOVA_PAGE_PORT="$(dev-port 2)"
    export NOVA_PAGE_PORT
    cd ../website
    bunx tsc --project e2e/nova
    HAUS_DEV_STACK=1 HAUS_E2E_TEST_DIR=./e2e/nova exec bun e2e/run-playwright.ts --grep "$journey" ;;
esac
