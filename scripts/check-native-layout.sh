#!/bin/bash
set -euo pipefail
output="$1"
if [[ $output != /* ]]; then output="$PWD/$output"; fi
cd "$(dirname "$0")/.."
odin run scripts/check-native-layout.odin -file -out:"$output" -vet -warnings-as-errors \
  -collection:kit=packages/haus-kit -collection:gallery=experiments/haus-metal/gallery \
  -collection:nova=apps/nova -collection:feature=apps/nova/features |
  xcrun clang -std=c11 -Werror -I. -x c -fsyntax-only -
