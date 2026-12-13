import { existsSync } from 'node:fs';
import { join } from 'node:path';

export const HEROUI_PACKAGE_PATH = 'apps/website/node_modules/@heroui-pro/react';

const REQUIRED_ARTIFACTS = ['dist/index.d.ts', 'dist/index.js', 'dist/css/index.css'];

export function heroUiPackageRoot(repositoryRoot) {
    return join(repositoryRoot, HEROUI_PACKAGE_PATH);
}

export function hasHeroUiArtifacts(packageRoot) {
    return REQUIRED_ARTIFACTS.every((artifact) => existsSync(join(packageRoot, artifact)));
}
