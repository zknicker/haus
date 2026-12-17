#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
find gallery ../../packages/haus-kit Sources/Gallery ../../apps/server/src/development/seed-{avatars,attachments} info.plist gallery.sh ../../apps/computer/assets/AppIcon.icns -type f ! -name '.DS_Store' -print0 |
  LC_ALL=C sort -z | xargs -0 shasum -a 256 | shasum -a 256
