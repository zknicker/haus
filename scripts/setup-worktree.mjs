import { spawnSync } from 'node:child_process';
import { existsSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { hasHeroUiArtifacts, heroUiPackageRoot } from './heroui-artifacts.mjs';

const varlockSpec = 'varlock@1.16.1';

const repositoryRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const heroUiRoot = heroUiPackageRoot(repositoryRoot);

resolveInstallToken('MERCHBASE_HUGEICONS_LICENSE_KEY');
process.env.HEROUI_AUTH_TOKEN ||= resolveInstallToken('HEROUI_PRO_CICD_TOKEN');

run('bun', ['install', '--frozen-lockfile'], repositoryRoot);

if (hasHeroUiArtifacts(heroUiRoot)) {
    console.log('HeroUI React Pro is ready.');
    process.exit(0);
}

const postinstall = join(heroUiRoot, 'dist/postinstall/index.js');
if (!existsSync(postinstall)) {
    fail(
        'HeroUI React Pro bootstrap package is missing. Run this setup again after checking Bun registry access.'
    );
}

console.log('Downloading the pinned HeroUI React Pro artifacts...');
run(process.execPath, [postinstall], heroUiRoot);

if (!hasHeroUiArtifacts(heroUiRoot)) {
    fail(
        'HeroUI React Pro authentication is required. The HEROUI_PRO_CICD_TOKEN schema item did not resolve; check 1Password access, or run `bunx heroui-pro@latest login` and try again.'
    );
}

// WARNING: A dev server started before this download caches a broken @heroui-pro/react resolution that outlives a restart.
rmSync(join(repositoryRoot, 'apps/website/node_modules/.vite'), {
    force: true,
    recursive: true,
});

console.log('HeroUI React Pro is ready.');

function resolveInstallToken(name) {
    const existing = process.env[name]?.trim();
    if (existing) {
        return existing;
    }

    const result = spawnSync('bunx', [varlockSpec, 'printenv', name], {
        cwd: repositoryRoot,
        encoding: 'utf8',
        env: { ...process.env, HAUS_RESOLVE_INSTALL_TOKENS: 'true' },
    });
    const value = result.status === 0 ? result.stdout.trim() : '';
    if (value) {
        process.env[name] = value;
        return value;
    }

    console.warn(
        `[setup] ${name} did not resolve from .env.schema; licensed installs may fail. Check 1Password access.`
    );
    return '';
}

function run(command, args, cwd) {
    const result = spawnSync(command, args, {
        cwd,
        env: process.env,
        stdio: 'inherit',
    });
    if (result.error) {
        fail(result.error.message);
    }
    if (result.status !== 0) {
        process.exit(result.status ?? 1);
    }
}

function fail(message) {
    console.error(message);
    process.exit(1);
}
