import { afterEach, expect, test } from 'bun:test';
import { modelOAuthCredentialSchema } from '@haus/api';
import { drainCleanups, live } from '../runner-test-server.ts';
import { apiKeyConnection, chatGptConnection, chatGptToken } from './codex-connections.fixture.ts';
import { codexRig, eventsOf, filesUnder, inTurn, says } from './codex-stand-in.ts';

afterEach(drainCleanups);

const refusal = () =>
    Response.json({ error: { message: 'Your token has expired.' } }, { status: 401 });

test('a ChatGPT token refused mid-turn is replaced and the turn goes on, with no token on disk or in the log', async () => {
    const rig = await codexRig({ answer: inTurn(refusal, () => says('msg_1', 'Done.')) });
    const session = await rig.open();
    await rig.book.replace([chatGptConnection('second')]);

    const turn = await session.startTurn({ prompt: 'Go.', signal: live() });
    const events = await eventsOf(turn.events);

    expect(events.at(-1)?.type).toBe('turn-finish');
    expect(rig.openAi.requests.map((request) => request.authorization)).toEqual([
        `Bearer ${chatGptToken('first')}`,
        `Bearer ${chatGptToken('second')}`,
    ]);
    await expectNowhere(rig, [
        chatGptToken('first'),
        chatGptToken('second'),
        'refresh-first',
        'refresh-second',
    ]);
});

test('a ChatGPT sign-in that cannot be renewed ends the turn as an access failure', async () => {
    const rig = await codexRig({ answer: refusal });
    const session = await rig.open();
    await rig.book.replace([]);

    const turn = await session.startTurn({ prompt: 'Go.', signal: live() });
    const events = await eventsOf(turn.events);

    expect(events.at(-1)).toMatchObject({
        category: 'access',
        title: 'The ChatGPT sign-in is gone. Sign in again in Settings → Models.',
        type: 'session-failure',
    });
    await expectNowhere(rig, [chatGptToken('first')]);
});

test('an OpenAI API key signs Codex in, stays off disk, and a refused key is an access failure', async () => {
    const key = 'sk-proj-test-0123456789abcdef';
    const rig = await codexRig({
        answer: inTurn(() => says('msg_1', 'Done.'), ...Array.from({ length: 12 }, () => refusal)),
        connection: apiKeyConnection(key),
    });
    const session = await rig.open();

    const first = await session.startTurn({ prompt: 'Go.', signal: live() });
    expect((await eventsOf(first.events)).at(-1)?.type).toBe('turn-finish');
    const second = await session.startTurn({ prompt: 'Again.', signal: live() });
    expect((await eventsOf(second.events)).at(-1)).toMatchObject({
        category: 'access',
        type: 'session-failure',
    });
    expect(new Set(rig.openAi.requests.map((request) => request.authorization))).toEqual(
        new Set([`Bearer ${key}`])
    );
    await expectNowhere(rig, [key]);
});

test('the stand-in sign-in is one Haus would store', () => {
    const { credential } = chatGptConnection('first');
    expect(credential.kind === 'oauth' && credential.credential).toEqual(
        modelOAuthCredentialSchema.parse(credential.kind === 'oauth' ? credential.credential : null)
    );
});

async function expectNowhere(
    rig: Awaited<ReturnType<typeof codexRig>>,
    secrets: readonly string[]
) {
    const files = await filesUnder(rig.dir);
    expect(files.length).toBeGreaterThan(3);
    const holders = files.filter(({ bytes }) => secrets.some((secret) => bytes.includes(secret)));
    expect(holders.map(({ name }) => name)).toEqual([]);
    expect(secrets.filter((secret) => rig.logs.join('\n').includes(secret))).toEqual([]);
}
