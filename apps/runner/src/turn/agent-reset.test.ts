import { afterEach, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openDispatchLedger } from '../dispatch/ledger.ts';
import { createConnectionBook } from '../model-connections/connection-book.ts';
import { createTurnHost } from './turn-host.ts';

let dataDir: string;
afterEach(async () => {
    await rm(dataDir, { force: true, recursive: true });
});

test('a full reset deletes the Agent data on the volume, and a restart or session reset keeps it', async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'haus-runner-reset-'));
    const agentDir = (agentId: string) => join(dataDir, 'agents', agentId);
    for (const agentId of ['agt_kept', 'agt_reset']) {
        await mkdir(join(agentDir(agentId), 'claude'), { recursive: true });
        await writeFile(join(agentDir(agentId), 'session.json'), '{"generation":1}');
    }
    const turnHost = createTurnHost({
        book: createConnectionBook(),
        config: { dataDir, maxAntigravity: 1, maxClaude: 1, maxCodex: 1, maxWarm: 1 },
        ledger: openDispatchLedger(dataDir),
        link: { send: () => undefined },
        log: () => undefined,
    });

    await turnHost.resetAgent('agt_kept', { scope: 'restart' });
    await turnHost.resetAgent('agt_kept', { scope: 'session', sessionGeneration: 2 });
    await turnHost.resetAgent('agt_reset', { scope: 'full', sessionGeneration: 2 });
    await expect(turnHost.resetAgent('../agt_kept', { scope: 'retire' })).rejects.toThrow(
        'is not an Agent id that can name a directory.'
    );
    await expect(
        turnHost.resetAgent('..', { scope: 'full', sessionGeneration: 2 })
    ).rejects.toThrow('is not an Agent id that can name a directory.');
    await turnHost.close();

    expect(await readdir(join(dataDir, 'agents'))).toEqual(['agt_kept']);
    expect((await readdir(agentDir('agt_kept'))).toSorted()).toEqual(['claude', 'session.json']);
});

test('a full reset applies once per session generation, and an older or repeated one keeps the data', async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'haus-runner-reset-'));
    const agentDir = join(dataDir, 'agents', 'agt_alpha');
    const turnHost = createTurnHost({
        book: createConnectionBook(),
        config: { dataDir, maxAntigravity: 1, maxClaude: 1, maxCodex: 1, maxWarm: 1 },
        ledger: openDispatchLedger(dataDir),
        link: { send: () => undefined },
        log: () => undefined,
    });

    await turnHost.resetAgent('agt_alpha', { scope: 'full', sessionGeneration: 3 });
    await mkdir(join(agentDir, 'claude'), { recursive: true });
    await turnHost.resetAgent('agt_alpha', { scope: 'full', sessionGeneration: 3 });
    await turnHost.resetAgent('agt_alpha', { scope: 'full', sessionGeneration: 2 });
    expect(await readdir(agentDir)).toEqual(['claude']);

    await turnHost.resetAgent('agt_alpha', { scope: 'retire' });
    await turnHost.close();
    expect(await readdir(join(dataDir, 'agents'))).toEqual([]);
    expect(await readdir(join(dataDir, 'agent-sessions'))).toEqual([]);
});
