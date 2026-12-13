import { expect, test } from 'bun:test';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readUpdateProgress } from './update.ts';

test('legacy persisted progress gains the stable bootstrap fields', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-progress-test-'));
    try {
        await writeFile(
            join(dataRoot, 'update.json'),
            `${JSON.stringify({
                detail: 'Waiting.',
                phase: 'waiting-for-agents',
                targetVersion: '1.1.0',
                updatedAt: '2026-07-27T12:00:00.000Z',
            })}\n`
        );
        expect(await readUpdateProgress(dataRoot)).toEqual({
            activeAgentCount: null,
            detail: 'Waiting.',
            downloadedBytes: null,
            failedPhase: null,
            phase: 'waiting-for-agents',
            targetVersion: '1.1.0',
            totalBytes: null,
            updatedAt: '2026-07-27T12:00:00.000Z',
        });
    } finally {
        await rm(dataRoot, { force: true, recursive: true });
    }
});
