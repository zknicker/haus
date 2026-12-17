#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .build/layout
header=.build/layout/clay.h
if [[ ! -f "$header" ]]; then
  curl -fsSL https://raw.githubusercontent.com/nicbarker/clay/v0.14/clay.h -o "$header"
fi
echo "c97241cc423af3fa11267978adce9cbb46274a2ad0709a5d4b2b1092dc27599d  $header" | shasum -a 256 -c -
odin build comparison/entry.odin -file -collection:kit=../../packages/haus-kit -build-mode:obj -no-entry-point -o:speed -out:.build/layout/custom.o
clang -O3 -I.build/layout comparison/layout.c .build/layout/custom.o -o .build/layout/compare
.build/layout/compare
