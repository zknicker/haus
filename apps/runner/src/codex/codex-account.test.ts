import { afterEach, expect, test } from 'bun:test';
import type { RunnerModelConnection } from '@haus/api';
import { drainCleanups, live } from '../runner-test-server.ts';
import { captainPolicy, chatGptConnection, codexRig, eventsOf, says } from './codex-stand-in.ts';

afterEach(drainCleanups);

const first = chatGptConnection('first');
const secondAccount: RunnerModelConnection['credential'] = {
    credential: {
        access: 'second',
        accountId: 'acct_2',
        expires: 4_000_000_000_000,
        refresh: 'refresh-second',
    },
    kind: 'oauth',
};

const cases: [string, RunnerModelConnection, string][] = [
    [
        'another connection',
        { ...first, credential: secondAccount, id: 'mc_other', label: 'ChatGPT 2' },
        'This conversation was made with ChatGPT. Turn it back on in Settings → Models, or start a fresh session to go on without the conversation.',
    ],
    [
        'the same connection, signed in again as someone else',
        { ...first, credential: secondAccount },
        'This conversation was made with the account ChatGPT was signed in to before. Sign in to that account again in Settings → Models, or start a fresh session to go on without the conversation.',
    ],
];

test.each(cases)(
    'when %s cannot open the conversation, the person hears which account it needs, and switching back goes on',
    async (_name, other, title) => {
        let isRefusing = false;
        const rig = await codexRig({
            answer: () =>
                isRefusing
                    ? Response.json(
                          {
                              error: {
                                  code: 'invalid_encrypted_content',
                                  message: 'The encrypted content could not be verified.',
                                  type: 'invalid_request_error',
                              },
                          },
                          { status: 400 }
                      )
                    : says('msg_1', 'Noted.'),
        });
        const turnWith = async (connection: RunnerModelConnection, resumeFrom?: string) => {
            const session = await rig.open(resumeFrom, { connection, policy: captainPolicy });
            const turn = await session.startTurn({ prompt: 'Heron.', signal: live() });
            const last = (await eventsOf(turn.events)).at(-1);
            return { last, sessionId: await session.stop() };
        };
        const { sessionId } = await turnWith(first);

        isRefusing = true;
        for (const _attempt of [1, 2]) {
            expect((await turnWith(other, sessionId)).last).toEqual({
                category: 'access',
                severity: 'error',
                title,
                type: 'session-failure',
            });
        }
        expect((await turnWith(first, sessionId)).last).toMatchObject({
            error: { name: 'RuntimeResumeRejectedError' },
        });

        isRefusing = false;
        expect((await turnWith(first, sessionId)).last?.type).toBe('turn-finish');
        expect(JSON.stringify(rig.openAi.requests.at(-1)?.input).split('Heron.')).toHaveLength(6);
    }
);
