import { afterEach, expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cleanups, drainCleanups } from '../runner-test-server.ts';
import { containerFreeBytes } from './memory-room.ts';

afterEach(drainCleanups);

const mb = 1024 * 1024;

test('all cached files count as free memory, used lately or not', async () => {
    const group = await controlGroup(String(4096 * mb));
    expect(containerFreeBytes(group)).toBe((4096 - 212 + 47 + 21) * mb);
});

test('a container without a limit, and a Mac, always have room', async () => {
    expect(containerFreeBytes(await controlGroup('max'))).toBe(Number.POSITIVE_INFINITY);
    expect(containerFreeBytes(join(tmpdir(), 'no-control-group'))).toBe(Number.POSITIVE_INFINITY);
});

async function controlGroup(limit: string) {
    const group = await mkdtemp(join(tmpdir(), 'haus-memory-room-'));
    cleanups.push(() => rm(group, { force: true, recursive: true }));
    await Promise.all([
        writeFile(join(group, 'memory.max'), `${limit}\n`),
        writeFile(join(group, 'memory.current'), `${212 * mb}\n`),
        writeFile(
            join(group, 'memory.stat'),
            `anon ${133 * mb}\ninactive_file ${47 * mb}\nactive_file ${21 * mb}\n`
        ),
    ]);
    return group;
}
