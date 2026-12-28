import { afterEach, describe, expect, test } from 'bun:test';
import type { RunnerModelConnection, RunnerUpFrame } from '@haus/api';
import { createConnectionBook } from '../model-connections/connection-book.ts';
import { drainCleanups } from '../runner-test-server.ts';
import { type AuthAnswer, chatGptAuthStandIn, issues } from './chatgpt-auth-stand-in.ts';
import { chatGptTokens } from './chatgpt-tokens.ts';
import {
    chatGptConnection,
    chatGptCredential,
    chatGptPlan,
    chatGptToken,
} from './codex-connections.fixture.ts';
import { codexRig, inTurn } from './codex-stand-in.ts';

afterEach(drainCleanups);

const minute = 60_000;

async function held(connections: RunnerModelConnection[], ...token: readonly AuthAnswer[]) {
    const auth = chatGptAuthStandIn({ token });
    const book = createConnectionBook();
    await book.replace(connections);
    const sent: RunnerUpFrame[] = [];
    const tokens = chatGptTokens({
        authUrl: auth.url,
        book,
        connectionId: 'mc_chatgpt',
        link: { send: (frame) => sent.push(frame) },
    });
    return { auth, book, sent, tokens };
}

describe('ChatGPT tokens', () => {
    test('a token with more than five minutes left is used as it is, and one with less is refreshed first', async () => {
        const good = chatGptCredential('first', Date.now() + 6 * minute);
        const lasting = await held([chatGptPlan(good)]);
        expect(await lasting.tokens.fresh()).toEqual(good);
        expect(lasting.auth.requests).toEqual([]);

        const { auth, tokens } = await held(
            [chatGptPlan(chatGptCredential('first', Date.now() + 4 * minute))],
            issues('second')
        );
        const from = Date.now();
        const fresh = await tokens.fresh();

        expect(fresh).toEqual(chatGptCredential('second', fresh.expires));
        expect(fresh.expires).toBeGreaterThanOrEqual(from + 60 * minute);
        expect(auth.sent('token')).toEqual([
            {
                client_id: 'app_EMoamEEZ73f0CkXaXp7hrann',
                grant_type: 'refresh_token',
                refresh_token: 'refresh-first',
            },
        ]);
    });

    test('callers at once refresh once, and all get the token it brought', async () => {
        const { auth, sent, tokens } = await held(
            [chatGptPlan(chatGptCredential('first', 0))],
            issues('second')
        );

        const fresh = await Promise.all([tokens.fresh(), tokens.fresh(), tokens.fresh()]);

        expect(fresh.map(({ access }) => access)).toEqual(
            Array.from({ length: 3 }, () => chatGptToken('second'))
        );
        expect(auth.sent('token')).toHaveLength(1);
        expect(sent).toMatchObject([
            { previousRefresh: 'refresh-first', type: 'runner-connection-credential' },
        ]);
    });

    test('a refused token is refreshed though it has not expired', async () => {
        const { book, tokens } = await held([chatGptConnection('first')], issues('second'));
        book.refuseAccess('mc_chatgpt', chatGptToken('first'));

        expect(await tokens.fresh()).toMatchObject({ refresh: 'refresh-second' });
    });

    test('a refresh outlives the turn that asked for it, and its rotated token is kept', async () => {
        const asked = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        const auth = chatGptAuthStandIn({
            token: [
                async () => {
                    asked.resolve();
                    await release.promise;
                    return issues('second')();
                },
            ],
        });
        const rig = await codexRig({
            answer: inTurn(),
            authUrl: auth.url,
            connection: chatGptPlan(chatGptCredential('first', 0)),
        });
        const stop = new AbortController();
        const opening = rig.harness
            .factory(rig.launch())
            .openSession({ resumeFrom: undefined, sessionId: 's', signal: stop.signal })
            .catch((error: unknown) => error);
        await asked.promise;
        stop.abort();
        expect(await opening).toBeInstanceOf(Error);
        release.resolve();

        const tokens = chatGptTokens({
            authUrl: auth.url,
            book: rig.book,
            connectionId: 'mc_chatgpt',
            link: { send: () => undefined },
        });
        expect(await tokens.fresh()).toMatchObject({ refresh: 'refresh-second' });
        expect(auth.sent('token')).toHaveLength(1);
    });

    test('the book’s current sign-in wins, and one that is gone says to sign in again', async () => {
        const { book, tokens } = await held([]);
        await expect(tokens.fresh()).rejects.toThrow(
            'The ChatGPT sign-in is gone. Sign in again in Settings → Models.'
        );

        await book.replace([chatGptConnection('first')]);
        expect(await tokens.fresh()).toEqual(chatGptCredential('first'));
    });
});
