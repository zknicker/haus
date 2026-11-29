#!/bin/bash

# Debug builds only: the demo Server's seeded avatars, for the widget fixture
# (`HAUS_WIDGET_FIXTURE=1`, see specs/ios-widgets.md). Release bundles carry none.

set -euo pipefail

if [[ "${CONFIGURATION}" != "Debug" ]]; then
    exit 0
fi

source_dir="${SRCROOT}/../server/src/development/seed-avatars"
destination="${TARGET_BUILD_DIR}/${UNLOCALIZED_RESOURCES_FOLDER_PATH}/WidgetFixtureAvatars"
mkdir -p "${destination}"
for file in blippy.png tiny.png owner.jpg; do
    cp "${source_dir}/${file}" "${destination}/${file}"
done
