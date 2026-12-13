import { expect, test } from 'bun:test';
import { mkdtempDisposableSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareDevPackage } from './dev-hosted-mcp.mjs';

test('only successful dev packages are reused for the same inputs', async () => {
    using root = mkdtempDisposableSync(join(tmpdir(), 'haus-packaging-'));
    let builds = 0;
    async function build(destination) {
        builds++;
        await mkdir(join(destination, 'hosted'), { recursive: true });
        await mkdir(join(destination, 'python/bin'), { recursive: true });
        await writeFile(join(destination, 'python/bin/python3.12'), 'fixture');
        if (builds === 1) {
            throw new Error('verification failed');
        }
    }
    await expect(prepareDevPackage(root.path, 'a', build)).rejects.toThrow('verification failed');
    await prepareDevPackage(root.path, 'a', build);
    await prepareDevPackage(root.path, 'a', build);
    expect(builds).toBe(2);
    await prepareDevPackage(root.path, 'b', build);
    expect(builds).toBe(3);
});
