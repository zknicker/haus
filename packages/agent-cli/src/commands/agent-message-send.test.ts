import { expect, test } from 'bun:test';
import type * as z from 'zod';
import type { AgentApiRequester } from '../agent-api-client.ts';
import type { AgentCliMessage } from '../agent-api-schemas.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import { runSend } from './agent-message-send.ts';

function message(id: string, sequence: number) {
    return {
        attachments: [],
        author: { id: 'usr_operator', kind: 'user', label: 'Operator', metadata: {} },
        body_kind: 'text',
        chat_id: 'chat_messages',
        content: `body-${id}`,
        created_at: `2026-08-17T12:00:${String(sequence).padStart(2, '0')}.000Z`,
        deleted_at: null,
        delivery_id: null,
        id,
        metadata: {},
        nonce: null,
        role: 'user',
        sender: { description: null, handle: 'operator', type: 'human' },
        sequence,
    } satisfies AgentCliMessage;
}

function depsFor(client: AgentApiRequester, outputs: string[]) {
    return {
        client,
        mintNonce: () => 'nonce',
        readStdin: async () => '',
        stdinIsTty: false,
        write: (text: string) => outputs.push(text),
    };
}

function sendArgs(
    values: Record<string, string>,
    flags: Record<string, boolean> = {},
    valueLists: Record<string, string[]> = {}
) {
    return { flags, help: false, positionals: [], valueLists, values } satisfies ParsedArgs;
}

interface CapturedSend {
    body?: Record<string, unknown>;
}

function capturingSendClient(captured: CapturedSend) {
    return {
        request: async <T>(_route: string, schema: z.ZodType<T>, input?: { body?: unknown }) => {
            captured.body = input?.body as Record<string, unknown>;
            return schema.parse({
                message: message('msg_sent', 7),
                recentUnread: [],
                state: 'sent',
            }) as T;
        },
    } satisfies AgentApiRequester;
}

test('send passes --cause through as the request body cause for a stdin send', async () => {
    const captured: CapturedSend = {};
    const deps = {
        ...depsFor(capturingSendClient(captured), []),
        readStdin: async () => 'the webhook failed twice',
    };

    await runSend(sendArgs({ '--target': '#general', '--cause': 'trf_41c2d8e9' }), deps);

    expect(captured.body).toEqual({
        cause: 'trf_41c2d8e9',
        content: 'the webhook failed twice',
        nonce: 'nonce',
        target: '#general',
    });
});

test('inline send preserves the channel and passes its parent reference', async () => {
    const captured: CapturedSend = {};
    await runSend(sendArgs({ '--target': '#general', '--reply-to': '1234abcd' }), {
        ...depsFor(capturingSendClient(captured), []),
        readStdin: async () => 'Here is the result.',
    });
    expect(captured.body).toEqual({
        content: 'Here is the result.',
        nonce: 'nonce',
        replyToMessageId: '1234abcd',
        target: '#general',
    });
});

test('a top-level send receipt states where it landed', async () => {
    const outputs: string[] = [];
    await runSend(sendArgs({ '--target': '#general' }), {
        ...depsFor(capturingSendClient({}), outputs),
        readStdin: async () => 'On it.',
    });
    expect(outputs.join('')).toBe(
        'Message sent to #general. Message ID: msg_sent\n' +
            'Posted at the top of #general; members see it in the channel.\n'
    );
});

test('a send accepts a Task target', async () => {
    const outputs: string[] = [];
    await runSend(sendArgs({ '--target': 'task:k3mq7xta' }), {
        ...depsFor(capturingSendClient({}), outputs),
        readStdin: async () => 'The fix is in review.',
    });
    expect(outputs.join('')).toStartWith('Message sent to task:k3mq7xta. Message ID: msg_sent\n');
});

test('saved drafts cannot be retargeted to a different inline parent', async () => {
    const captured: CapturedSend = {};
    await expect(
        runSend(
            sendArgs(
                { '--target': '#general', '--reply-to': '1234abcd' },
                { '--send-draft': true }
            ),
            depsFor(capturingSendClient(captured), [])
        )
    ).rejects.toThrow('--send-draft preserves the saved reply target');
    expect(captured.body).toBeUndefined();
});

test('send carries --cause alongside attachments', async () => {
    const captured: CapturedSend = {};
    const deps = {
        ...depsFor(capturingSendClient(captured), []),
        readStdin: async () => 'chart attached',
    };

    await runSend(
        sendArgs(
            { '--target': 'captain:@orbit', '--cause': 'rmf_9a8b7c6d', '--attachment-id': 'att_2' },
            {},
            { '--attachment-id': ['att_1', 'att_2'] }
        ),
        deps
    );

    expect(captured.body).toEqual({
        attachmentIds: ['att_1', 'att_2'],
        cause: 'rmf_9a8b7c6d',
        content: 'chart attached',
        nonce: 'nonce',
        target: 'captain:@orbit',
    });
});

test('send carries --cause in the --send-draft and --anyway modes', async () => {
    const draft: CapturedSend = {};
    await runSend(
        sendArgs({ '--target': '#general', '--cause': 'trf_41c2d8e9' }, { '--send-draft': true }),
        depsFor(capturingSendClient(draft), [])
    );
    expect(draft.body).toEqual({
        cause: 'trf_41c2d8e9',
        nonce: 'nonce',
        sendDraft: true,
        target: '#general',
    });

    const anyway: CapturedSend = {};
    await runSend(
        sendArgs(
            { '--target': 'task:k3mq7xta', '--cause': 'rmf_9a8b7c6d' },
            { '--send-draft': true, '--anyway': true }
        ),
        depsFor(capturingSendClient(anyway), [])
    );
    expect(anyway.body).toEqual({
        cause: 'rmf_9a8b7c6d',
        continueAnyway: true,
        nonce: 'nonce',
        sendDraft: true,
        target: 'task:k3mq7xta',
    });
});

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

test('a freshness hold explains recovery without automatically sending a human answer', async () => {
    const outputs: string[] = [];
    let calls = 0;
    const client: AgentApiRequester = {
        request: async <T>(_route: string, schema: z.ZodType<T>) => {
            calls += 1;
            return schema.parse({
                state: 'held',
                continueAnywaySuggested: false,
                formalMentionCount: 0,
                newMessageCount: 1,
                omittedMessageCount: 0,
                reholdCount: 1,
                shownMessages: [message('msg_newer', 8)],
            }) as T;
        },
    };
    await runSend(sendArgs({ '--target': '#general' }), {
        ...depsFor(client, outputs),
        readStdin: async () => 'The requested answer.',
    });
    expect(calls).toBe(1);
    expect(outputs[0]).toContain('Your message was not sent');
    expect(outputs[0]).toContain('--send-draft');
    expect(outputs[0]).toContain(
        'If what you just read already says what you meant to say (for example, someone already answered), or makes your message unnecessary, send nothing.'
    );
    expect(outputs[0]).not.toContain('If a human request still needs an answer');
    expect(outputs[0]).not.toContain('Message sent to');
});

test('send prints one line per already-failed image generation after the receipt', async () => {
    const outputs: string[] = [];
    const client: AgentApiRequester = {
        request: async <T>(_route: string, schema: z.ZodType<T>) =>
            schema.parse({
                failedImageGenerations: [
                    {
                        id: 'img_failedone',
                        modelDisplayName: 'Nano Banana 2.1',
                        reason: 'The Gemini key was rejected.',
                    },
                ],
                message: message('msg_sent', 7),
                recentUnread: [],
                state: 'sent',
            }) as T,
    };
    await runSend(sendArgs({ '--target': '#general' }), {
        ...depsFor(client, outputs),
        readStdin: async () => '[Generated image](image-generation://img_failedone)',
    });
    expect(outputs[0]).toContain('Message sent to #general. Message ID: msg_sent');
    expect(outputs[0]).toContain(
        'Image generation img_failedone (Nano Banana 2.1) already failed: The Gemini key was rejected. Tell the person; retry with haus image generate if useful.'
    );
});
