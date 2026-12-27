import { afterEach, expect, test } from 'bun:test';
import { drainCleanups } from '../runner-test-server.ts';
import {
    antigravityRig,
    ask,
    calls,
    conversationOf,
    inTurn,
    ran,
    says,
    systemPromptOf,
    textsOf,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

test('a full context is compacted by Antigravity, shows as one, and keeps the prompt, rules and memory', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => calls('bash', { command: 'again' }, 2000),
            () => says('Done.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    const events = await ask(session, 'Read a lot.', {
        context: {
            changes: 'RULE: be kind.',
            current: { memory: 'Ada likes herons.', rules: 'RULE: be kind.' },
        },
    });

    const [, compacting, after, restated] = rig.gemini.requests;
    expect(conversationOf(compacting)).toContain('summary');
    expect(conversationOf(after)).toContain('SUMMARY OF IT ALL');
    expect(systemPromptOf(after)).toContain('You are a Haus Task.');
    expect(conversationOf(restated)).toContain('RULE: be kind.');
    expect(conversationOf(restated)).toContain('Ada likes herons.');
    const [begun, done, ...others] = events.filter(
        (event) => 'toolName' in event && event.toolName === 'compaction'
    );
    expect(begun?.type).toBe('tool-call');
    expect(done).toMatchObject({
        output: { tokensAfter: 2010, tokensBefore: 60_510 },
        type: 'tool-result',
    });
    expect(others).toEqual([]);
    expect(events.at(-1)?.type).toBe('turn-finish');
    expect(await session.contextUsage()).toMatchObject({ compactAtTokens: 50_000 });
});

test('a running turn gets back only the messages the summary cut, after rules and memory', async () => {
    const older = `${'Visit notes. '.repeat(1000)}Shop 600 opens at noon.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Noted.'),
            () => says('Sure.'),
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => calls('bash', { command: 'again' }, 2000),
            () => says('Done.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    await ask(session, older);
    await ask(session, 'Any questions?');
    await ask(session, 'Read a lot.', {
        context: { changes: '', current: { memory: null, rules: 'RULE: be kind.' } },
    });

    const texts = textsOf(rig.gemini.requests.at(-1));
    const restated = texts.find((text) => text.includes('<haus-summarized>'));
    expect(restated).toContain('RULE: be kind.');
    expect(restated).toContain(older);
    expect(restated).not.toContain('Any questions?');
    expect(restated).not.toContain('Read a lot.');
});

test('older messages a summary cut leave room for the next request', async () => {
    const notes = Array.from(
        { length: 12 },
        (_, index) => `${'Notes. '.repeat(3000)}Note ${index}.`
    );
    const rig = await antigravityRig({
        answer: inTurn(
            ...notes.map(() => () => says('Sure.')),
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('Read.', 2000)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    for (const text of [...notes, 'Read a lot.', 'Which note came last?']) {
        await ask(session, text);
    }
    const asked = textsOf(rig.gemini.requests.at(-1)).at(-1);
    expect(asked).toContain('Note 11.');
    expect(asked).not.toContain('Note 0.');
    expect(asked).toContain('Which note came last?');
});

test('a running turn gets nothing back when the summary kept every message', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => calls('bash', { command: 'again' }, 2000),
            () => says('Done.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const events = await ask(await rig.open(), 'Read a lot.', {
        context: {
            changes: 'RULE: be kind.',
            current: { memory: null, rules: 'RULE: be kind.' },
        },
    });
    expect(conversationOf(rig.gemini.requests.at(-1))).not.toContain('haus-summarized');
    expect(events.at(-1)?.type).toBe('turn-finish');
});

test('when a summary loses its notes, the turn gets the record of all it ran, each time', async () => {
    const notes = 'A long note. '.repeat(3000);
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'first' }, 60_000),
            () => says(notes, 60_500),
            () => calls('bash', { command: 'second' }, 60_000),
            () => says(notes, 60_500),
            () => calls('bash', { command: 'third' }, 2000),
            () => says('All ran.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    await ask(await rig.open(), 'Run all three.');
    const record = textsOf(rig.gemini.requests.at(-1)).find((text) =>
        text.includes('<haus-summarized>')
    );
    expect(record).toContain('- bash {"command":"first"}\n- bash {"command":"second"}\n');
    expect(record).not.toContain('Run all three.');
});

test('a turn that had done nothing yet when the summary lost its notes is promised no record', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Ready.', 60_000),
            () => says('A long note. '.repeat(3000), 60_500),
            () => calls('bash', { command: 'first' }, 2000),
            () => says('It ran.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    const session = await rig.open();
    await ask(session, 'Get ready.');
    await ask(session, 'Run it.');
    const texts = rig.gemini.requests.map((sent) => textsOf(sent).join('\n'));
    expect(texts).toHaveLength(4);
    expect(texts[2]).toContain('A long note.');
    expect(texts[2]).not.toContain('</summary>');
    expect(texts[3]).not.toContain('its own record');
});

test('a turn whose message the summary cut goes on once, knowing what it did and wrote', async () => {
    const long = `${'Visit notes. '.repeat(1000)}Then run the second command.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'first' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('The first one ran.', 2000),
            () => calls('bash', { command: 'second' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('Both ran.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    const events = await ask(await rig.open(), long);
    const [, , cut, goesOn] = rig.gemini.requests.map(conversationOf);
    expect(cut?.includes('second command')).toBe(false);
    expect(goesOn?.includes(long)).toBe(true);
    const asked = goesOn?.slice(goesOn.indexOf('<haus-cut-request>'));
    expect(asked).toContain('bash {\\\"command\\\":\\\"first\\\"}');
    expect(asked).toContain('wrote: The first one ran.');
    expect(rig.gemini.requests).toHaveLength(6);
    expect(events.filter(({ type }) => type === 'turn-finish')).toHaveLength(1);
    expect(events.at(-1)?.type).toBe('turn-finish');
});

test('a finished turn whose message survived is not asked again, and the next one gets the older messages', async () => {
    const older = `${'Visit notes. '.repeat(1000)}Shop 600 opens at noon.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Noted.'),
            () => calls('bash', { command: 'deploy' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('Deployed.', 2000),
            () => says('At noon.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    const session = await rig.open();
    await ask(session, older);
    const events = await ask(session, 'Deploy once.');
    expect(rig.gemini.requests).toHaveLength(4);
    expect(conversationOf(rig.gemini.requests[3])).toContain('Deploy once.');
    expect(conversationOf(rig.gemini.requests[3]).includes(older)).toBe(false);
    expect(events.at(-1)?.type).toBe('turn-finish');

    await ask(session, 'When does shop 600 open?');
    expect(rig.gemini.requests).toHaveLength(5);
    expect(conversationOf(rig.gemini.requests[4]).includes(older)).toBe(true);
});
