import { expect, test } from 'bun:test';
import type { AgentApiRequester } from '../agent-api-client.ts';
import { AgentCliError } from '../agent-error.ts';
import {
    type CapturedSend,
    capturingSendClient,
    depsFor,
    message,
    sendArgs,
} from './agent-message-send.fixture.ts';
import { runSend } from './agent-message-send.ts';

test('send omits cause entirely when no fire caused the message', async () => {
    const captured: CapturedSend = {};
    const deps = {
        ...depsFor(capturingSendClient(captured), []),
        readStdin: async () => 'ordinary reply',
    };

    await runSend(sendArgs({ '--target': '#general' }), deps);

    expect(captured.body).not.toHaveProperty('cause');
});

test('send rejects an empty --cause locally before any request', async () => {
    let called = false;
    const client: AgentApiRequester = {
        request: async () => {
            called = true;
            throw new Error('unreachable');
        },
    };

    await expect(
        runSend(sendArgs({ '--target': '#general', '--cause': '  ' }), depsFor(client, []))
    ).rejects.toMatchObject({ code: 'INVALID_ARG', message: '--cause requires a fire id.' });
    expect(called).toBe(false);
});

test('send passes --from through as the message this post is for, never beside a fire', async () => {
    const captured: CapturedSend = {};
    const deps = {
        ...depsFor(capturingSendClient(captured), []),
        readStdin: async () => 'Can you check the retry rule?',
    };

    await runSend(sendArgs({ '--target': '#retries', '--from': ' 1a2b3c4d ' }), deps);
    expect(captured.body).toEqual({
        content: 'Can you check the retry rule?',
        from: '1a2b3c4d',
        nonce: 'nonce',
        target: '#retries',
    });

    captured.body = undefined;
    await expect(
        runSend(sendArgs({ '--target': '#retries', '--from': ' ' }), deps)
    ).rejects.toMatchObject({ code: 'INVALID_ARG' });
    await expect(
        runSend(
            sendArgs({ '--cause': 'trf_41c2d8e9', '--from': '1a2b3c4d', '--target': '#retries' }),
            deps
        )
    ).rejects.toMatchObject({ code: 'INVALID_ARG' });
    expect(captured.body).toBeUndefined();
});

test('send surfaces the Server INVALID_ARG message for an unusable cause', async () => {
    const client: AgentApiRequester = {
        request: async () => {
            throw new AgentCliError(
                'INVALID_ARG',
                'cause trf_41c2d8e9 belongs to a trigger you do not own.'
            );
        },
    };
    const deps = {
        ...depsFor(client, []),
        readStdin: async () => 'body',
    };

    await expect(
        runSend(sendArgs({ '--target': '#general', '--cause': 'trf_41c2d8e9' }), deps)
    ).rejects.toMatchObject({
        code: 'INVALID_ARG',
        message: 'cause trf_41c2d8e9 belongs to a trigger you do not own.',
    });
});
