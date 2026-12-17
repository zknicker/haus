#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build/examples
features=(gallery/features/*/story.odin)
for entry in "${features[@]}"; do
  odin check "$(dirname "$entry")" -no-entry-point -vet -warnings-as-errors -collection:kit=../../packages/haus-kit -collection:gallery=gallery
done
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
} > .build/examples/registry.odin
odin test ../../packages/haus-kit/ui -out:.build/ui-tests
odin test gallery/catalog -collection:kit=../../packages/haus-kit -out:.build/catalog-tests
odin test gallery/shell -collection:kit=../../packages/haus-kit -collection:gallery=gallery -collection:feature=gallery/features -collection:registry=.build -out:.build/shell-tests
