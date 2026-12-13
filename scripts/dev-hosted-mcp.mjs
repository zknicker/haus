import { Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { packageHostedMcp } from './package-hosted-mcp.mjs';

async function fingerprint() {
    const source = 'apps/hosted-mcp';
    const files = [
        ...new Bun.Glob(source + '/hosted/**/*.py').scanSync('.'),
        source + '/uv.lock',
        source + '/pyproject.toml',
        'scripts/package-hosted-mcp.mjs',
        'scripts/verify-hosted-mcp.ts',
        'apps/server/src/hosted-mcp/verify-package.ts',
        'apps/server/src/hosted-mcp/catalog.ts',
    ];
    const hash = createHash('sha256').update(process.platform + process.arch);
    for (const file of files.sort()) {
        hash.update(file).update(await readFile(file));
    }
    return hash.digest('hex');
}

export async function prepareDevPackage(root, key, build) {
    await mkdir(root, { recursive: true });
    using lock = new Database(path.join(root, 'preparation.sqlite'));
    lock.run('PRAGMA busy_timeout=90000');
    lock.run('BEGIN IMMEDIATE');
    const destination = path.join(root, 'skool');
    const stamp = path.join(destination, 'hosted', '.verified');
    const ready =
        (await Bun.file(stamp).exists()) &&
        (await Bun.file(stamp).text()) === key &&
        (await Bun.file(path.join(destination, 'python/bin/python3.12')).exists());
    if (!ready) {
        await build(destination);
        await writeFile(stamp, key);
    }
    lock.run('COMMIT');
}

if (import.meta.main) {
    await prepareDevPackage(
        path.resolve('.context/hosted-mcp'),
        await fingerprint(),
        packageHostedMcp
    );
}
