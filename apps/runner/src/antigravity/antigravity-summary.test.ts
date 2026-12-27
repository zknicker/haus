import { afterEach, expect, test } from 'bun:test';
import { join } from 'node:path';
import { drainCleanups } from '../runner-test-server.ts';
import { antigravityRig, ask, calls, inTurn, ran, says } from './antigravity-stand-in.ts';
import { keepsNotes, loggedSummary, sentSummary } from './antigravity-summary.ts';

afterEach(drainCleanups);

async function compactedWith(notes: string, compactAtTokens: number) {
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'read' }, compactAtTokens + 10_000),
            () => says(`<summary>${notes}LAST NOTE</summary>`, compactAtTokens + 10_500),
            () => says('Done.', 2000)
        ),
        settings: { compactAtTokens },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    await ask(session, `${'Shelf log. '.repeat(900)}Read a lot.`);
    const process = join(rig.dir, 'agt_1');
    return {
        logged: loggedSummary(process, session.sessionId)?.summary ?? '',
        sent: sentSummary(process, session.sessionId)?.summary ?? '',
    };
}

test('a summary is read as Gemini got it, where Antigravity’s log leaves out its end', async () => {
    const { logged, sent } = await compactedWith('A long note. '.repeat(3000), 256_000);
    expect(logged.includes('LAST NOTE')).toBe(false);
    expect(sent.includes('LAST NOTE')).toBe(true);
    expect(keepsNotes(sent)).toBe(true);
});

test('a summary too long for the compaction limit loses the end of its notes', async () => {
    const { sent } = await compactedWith('A long note. '.repeat(3000), 50_000);
    expect(sent.includes('LAST NOTE')).toBe(false);
    expect(keepsNotes(sent)).toBe(false);
});
