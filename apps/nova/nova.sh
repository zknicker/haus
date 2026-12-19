#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
kit=../../packages/haus-kit
app=".build/Haus Nova.app"
mode=${1:-open}
display=
case "$mode" in
  open|check|build) ;;
  live)
    case "${2:-}" in
      smoke|code|interrupt|recover) mode=compare ;;
      *) echo "Choose smoke, code, interrupt or recover." >&2; exit 2 ;;
    esac ;;
  compare)
    export NOVA_LIVE_PACING=0
    if [[ ${2:-} == chat.composer && ${3:-} == --live-pacing ]]; then
      echo "Nova will briefly show a click-through window to sample display timing."
      export NOVA_LIVE_PACING=1
    fi
    case "${2:-}" in
      chat.project|chat.dm|chat.search|chat.realtime|rich.references|agent.profile) journey="${2/./\\.}$" ;;
      agent.tasks|agent.decisions|agent.activity|work.issues|agent.turn|agent.claims) journey="${2/./\\.}$" ;;
      settings.appearance|agent.reminders|settings.usage|agent.skills|agent.triggers|desktop.notifications) journey="${2/./\\.}$" ;;
      drive.files|drive.revisions|drive.sharing|browser.tabs|rich.pages) journey="${2/./\\.}$" ;;
      chat.all) journey='chat\.all$' ;;
      chat.composer|chat.history|chat.engagements|chat.reactions|chat.replies|chat.attachments) journey="chat\\.${2#chat.}$" ;;
      shell.home|shell.commands|shell.panes|shell.windows) journey="shell\\.${2#shell.}$" ;;
      shell.sidebar|shell.tabs)
        if [[ ${3:-} != --foreground ]]; then
          echo "$2 uses the desktop. To opt in, run ./nova.sh compare $2 --foreground" >&2
          exit 2
        fi
        display=--headed
        journey="shell\\.${2#shell.}$" ;;
      *) echo "See apps/nova/parity/inventory.json for available journeys." >&2; exit 2 ;;
    esac ;;
  *) echo "Usage: ./nova.sh [open|check|build|live <scenario>|compare <journey> [--foreground|--live-pacing]]" >&2; exit 2 ;;
esac
if [[ $mode == compare && -z $display ]]; then app=".build/Nova Comparison.app"; fi
mkdir -p .build
bash ../../scripts/check-native-layout.sh .build/check-layout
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
if [[ $mode == compare && -z $display ]]; then
  plutil -insert LSUIElement -bool true "$app/Contents/Info.plist"
  plutil -replace CFBundleIdentifier -string chat.haus.nova.comparison "$app/Contents/Info.plist"
  plutil -replace CFBundleName -string "Nova Comparison" "$app/Contents/Info.plist"
fi
plutil -insert HausServerPort -integer "$(dev-port 3)" "$app/Contents/Info.plist"
cp ../computer/assets/AppIcon.icns .build/kit.metallib "$app/Contents/Resources/"
cp ../ios-swift/Sources/HausUI/Resources/channel-icons.json "$app/Contents/Resources/"
cp .build/release/Nova "$app/Contents/MacOS/"
codesign --force --sign - "$app"
codesign --verify --strict "$app"
case "$mode" in
  open) exec open "$app" ;;
  compare)
    if [[ $1 == live ]]; then
      cd ../..
      exec bun scripts/eval/nova.mjs "$2"
    fi
    NOVA_PAGE_PORT="$(dev-port 2)"
    export NOVA_PAGE_PORT
    cd ../website
    bunx tsc --project e2e/nova --incremental --tsBuildInfoFile ../nova/.build/e2e.tsbuildinfo
    runner=e2e/run-playwright.ts
    case "$2" in
      drive.files|drive.revisions|rich.pages) runner=e2e/nova/with-storage.mjs ;;
    esac
    HAUS_DEV_STACK=1 HAUS_E2E_TEST_DIR=./e2e/nova exec bun "$runner" --grep "$journey" $display ;;
esac
