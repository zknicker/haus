#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build/examples
features=(gallery/features/*/story.odin)
for entry in "${features[@]}"; do
  odin check "$(dirname "$entry")" -no-entry-point -collection:gallery=gallery/kit
done
{
  echo 'package examples'
  echo 'import "gallery:ui"'
  for i in "${!features[@]}"; do
    name=$(basename "$(dirname "${features[$i]}")")
    echo "import f$i \"feature:$name\""
  done
  echo "all :: proc() -> [${#features[@]}]ui.Example { return {"
  for i in "${!features[@]}"; do
    echo "f$i.story(),"
  done
  echo '} }'
} > .build/examples/registry.odin
odin test gallery/kit/ui -out:.build/ui-tests
odin test gallery/shell -collection:gallery=gallery/kit -collection:feature=gallery/features -collection:registry=.build -out:.build/shell-tests
