import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { antigravityBinary, antigravityBuild } from './antigravity-binary.ts';

const { directory, sha512, url } = antigravityBuild();

if (!existsSync(antigravityBinary())) {
    const parent = dirname(directory);
    await mkdir(parent, { recursive: true });
    const response = await fetch(url);
    if (!response.ok) {
        throw new Error(`Google answered ${response.status} for ${url}.`);
    }
    const archive = new Uint8Array(await response.arrayBuffer());
    const found = createHash('sha512').update(archive).digest('hex');
    if (found !== sha512) {
        throw new Error(`The Antigravity archive has sha512 ${found}, not ${sha512}.`);
    }
    const staged = await mkdtemp(join(parent, 'install-'));
    try {
        const unpacked = join(staged, 'unpacked');
        await mkdir(unpacked, { mode: 0o755 });
        await Bun.write(join(staged, 'archive.tar.gz'), archive);
        const { exitCode, stderr } = Bun.spawnSync([
            'tar',
            '-xzf',
            join(staged, 'archive.tar.gz'),
            '-C',
            unpacked,
            '--no-same-owner',
        ]);
        if (exitCode !== 0) {
            throw new Error(`tar could not unpack Antigravity: ${stderr.toString()}`);
        }
        await rename(unpacked, directory).catch((error: unknown) => {
            if (!existsSync(antigravityBinary())) {
                throw error;
            }
        });
    } finally {
        await rm(staged, { force: true, recursive: true });
    }
}

console.log(antigravityBinary());
