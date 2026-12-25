import { afterEach, expect, test } from 'bun:test';
import type { RunnerModelConnection } from '@haus/api';
import { drainCleanups, live } from '../runner-test-server.ts';
import {
    apiKeyConnection,
    chatGptConnection,
    codexRig,
    eventsOf,
    inTurn,
    responds,
    runs,
    says,
} from './codex-stand-in.ts';

afterEach(drainCleanups);

const signIns: [string, RunnerModelConnection][] = [
    ['a ChatGPT sign-in', chatGptConnection('first')],
    ['an API key', apiKeyConnection('sk-proj-test-0123456789abcdef')],
];

test.each(signIns)(
    'with %s, a full context is compacted by OpenAI’s server and the turn goes on from what it returns',
    async (_name, connection) => {
        const rig = await codexRig({
            answer: inTurn(
                () => runs('c_1', 'text("read")', 60_000),
                () =>
                    responds([
                        { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                    ]),
                () => says('msg_1', 'Done.')
            ),
            connection,
            settings: { compactAtTokens: 50_000 },
        });
        const session = await rig.open();
        const turn = await session.startTurn({ prompt: 'Read a lot.', signal: live() });
        const events = await eventsOf(turn.events);

        const [, compacting, after] = rig.openAi.requests;
        expect(compacting?.input.at(-1)).toMatchObject({ type: 'compaction_trigger' });
        expect(after?.input).toContainEqual(
            expect.objectContaining({ encrypted_content: 'made-by-openai', type: 'compaction' })
        );
        expect(
            events
                .filter((event) => 'toolName' in event && event.toolName === 'compaction')
                .map((event) => event.type)
        ).toEqual(['tool-call', 'tool-result']);
        expect(
            events.flatMap((event) => (event.type === 'step-finish' ? [event.contextTokens] : []))
        ).toEqual([60_000, 100]);
        expect(events.at(-1)).toMatchObject({
            type: 'turn-finish',
            usage: { inputTokens: 60_100, outputTokens: 20, totalTokens: 60_120 },
        });
    }
);
