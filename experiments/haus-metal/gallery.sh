#!/bin/bash
set -euo pipefail
if [[ ${1:-} == catalog ]]; then
  shift
  exec bun "$(dirname "$0")/catalog/generate.ts" "$@"
fi
cd "$(dirname "$0")"
app=".build/Haus Gallery.app"
binary="$app/Contents/MacOS/Gallery"

case "${1:-open}" in
  doctor)
    odin version
    xcrun -f metal
    xcrun swiftc --version
    codesign --verify --strict "$app"
    if ! gallery/fingerprint.sh | cmp -s - .build/gallery.sha256; then
      echo "Gallery sources changed. Rebuild required."; exit 1
    fi
    echo "Ready: $binary" ;;
  check) exec gallery/check.sh ;;
  dev) shift; exec bun gallery/dev.ts "$@" ;;
  build) exec gallery/build.sh ;;
  open) gallery/build.sh; exec open "$app" ;;
  review)
    if ! ./gallery.sh doctor; then gallery/build.sh; fi
    cd ../../apps/website
    mkdir -p ../nova/.build
    bunx tsc --project e2e/nova --incremental --tsBuildInfoFile ../nova/.build/e2e.tsbuildinfo
    HAUS_DEV_STACK=1 HAUS_E2E_TEST_DIR=./e2e/nova exec bun e2e/run-playwright.ts --grep "gallery\.review$" ;;
  verify|drive|window-check)
    mode=$1
    shift
    if ! ./gallery.sh doctor; then gallery/build.sh; fi
    export GALLERY_OUTPUT
    GALLERY_OUTPUT=$(mktemp -d "$PWD/.build/$mode.XXXXXXXX")
    echo "Evidence $GALLERY_OUTPUT"
    cp .build/gallery.sha256 "$GALLERY_OUTPUT/"
    "$binary" "--$mode" "$@" | tee "$GALLERY_OUTPUT/actions.log"
    if [[ $mode == verify && $# == 0 ]]; then
      gallery/fingerprint.sh | cmp - "$GALLERY_OUTPUT/gallery.sha256"
      printf '%s\n' "${GALLERY_OUTPUT##*/}" > .build/verified-run
    fi ;;
  new)
    name=${2:-}
    if [[ ! "$name" =~ ^[0-9]{2}-[a-z][a-z0-9-]*$ ]]; then
      echo "Use a two-digit order and a slug, e.g. 49-badge"; exit 1
    fi
    dir="gallery/features/$name"
    mkdir "$dir"
    title=$(echo "${name:3}" | awk -F- '{for(i=1;i<=NF;i++) printf "%s%s%s",(i>1?" ":""),toupper(substr($i,1,1)),substr($i,2)}')
    sed "s/STORY_PACKAGE/feature_${name//-/_}/g;s/STORY_TITLE/$title/g" gallery/story.template > "$dir/story.odin"
    echo "Edit $dir/story.odin, then run ./gallery.sh drive '$title' Active" ;;
  *) echo "Usage: ./gallery.sh [open|dev [--background]|doctor|check|build|verify [group ...]|review|catalog [--proof result.json]|window-check|drive [control ...]|new NN-slug]"; exit 1 ;;
esac
