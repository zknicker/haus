import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { convertIcons, report } from './hugeicon-paths.ts';

const iosRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(iosRoot, '../..');
const catalogPath = join(
    repoRoot,
    'apps/website/src/components/chats/channel-icon-catalog.generated.ts'
);
const iconDistPath = join(
    repoRoot,
    'apps/website/node_modules/@hugeicons-pro/core-solid-rounded/dist/esm'
);
const outputPath = join(iosRoot, 'Sources/HausUI/Resources/channel-icons.json');

const names = [...readFileSync(catalogPath, 'utf8').matchAll(/name: "([A-Za-z0-9]+)"/gu)].map(
    (match) => match[1]
);

if (names.length === 0) {
    throw new Error(`No icon names found in ${catalogPath}. Regenerate the web catalog first.`);
}

const result = await convertIcons(iconDistPath, names);
writeFileSync(outputPath, `${JSON.stringify({ icons: result.icons, version: 1 })}\n`);

report(outputPath, result, statSync(outputPath).size);
