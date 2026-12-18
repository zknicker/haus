#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
output=.build
if [[ ${1:-} == --registry-only ]]; then output=${2:?Missing build directory}; fi
mkdir -p "$output/examples"
features=(gallery/features/*/story.odin)
# Keep Swift routing in lockstep with the Odin registry, including duplicate slugs.
{
  echo 'enum StoryID: Int32 {'
  for entry in "${features[@]}"; do
    name=$(basename "$(dirname "$entry")")
    echo "    case story${name//-/_}"
  done
  echo '}'
} > "$output/story-id.swift"
{
  echo 'package examples'
  echo 'import "gallery:catalog"'
  for i in "${!features[@]}"; do
    name=$(basename "$(dirname "${features[$i]}")")
    echo "import f$i \"feature:$name\""
  done
  echo "all :: proc() -> [${#features[@]}]catalog.Example { return {"
  for i in "${!features[@]}"; do
    echo "f$i.story(),"
  done
  echo '} }'
} > "$output/examples/registry.odin"
if [[ ${1:-} == --registry-only ]]; then exit 0; fi
for entry in "${features[@]}"; do
  odin check "$(dirname "$entry")" -no-entry-point -vet -warnings-as-errors -collection:kit=../../packages/haus-kit -collection:gallery=gallery
done
odin test ../../packages/haus-kit/ui -out:.build/ui-tests
odin test gallery/catalog -collection:kit=../../packages/haus-kit -out:.build/catalog-tests
odin test gallery/shell -collection:kit=../../packages/haus-kit -collection:gallery=gallery -collection:feature=gallery/features -collection:registry=.build -out:.build/shell-tests
