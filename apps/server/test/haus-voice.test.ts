import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AddressInfo } from 'node:net';
import { appProtocolHeaders, appProtocolVersion } from '@haus/api';
import { WebSocket, WebSocketServer } from 'ws';
import { messageCreatedTopic } from '../src/realtime/topics.ts';
import { createHomedAgent } from './agent-home.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import type { JsonObject } from './json-value.ts';
import { captureTopic } from './realtime-capture.ts';
import {
    connectRunner,
    frameOfType,
    type RunnerClient,
    testRunnerToken,
} from './runner.fixture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let serverId: string;
let chatId: string;
let agentId: string;
let runner: RunnerClient;
let provider: WebSocket;
const upstream = new WebSocketServer({ port: 0 });
const received: JsonObject[] = [];
const arrivals = new Set<() => void>();
let ownerUserId: string;

beforeAll(async () => {
    upstream.on('connection', (socket) => {
        provider = socket;
        socket.on('message', (bytes) => {
            const event: JsonObject = JSON.parse(bytes.toString());
            received.push(event);
            notify();
            if (event.type === 'session.start') {
                socket.send(JSON.stringify({ type: 'session.started' }));
            }
            if (event.type === 'session.close') {
                socket.send(
                    JSON.stringify({
                        type: 'error',
                        error: {
                            code: 'session_closing',
                            message: 'A pending context append was rejected.',
                        },
                    })
                );
                socket.send(JSON.stringify({ type: 'session.closed' }));
            }
        });
    });
    const address = upstream.address();
    if (!isAddressInfo(address)) {
        throw new Error('Expected test socket address');
    }
    harness = await startHausServerHarness({
        openAiApiKey: 'test-only',
        connectLive: () => new WebSocket(`ws://127.0.0.1:${address.port}`),
    });
    runner = connectRunner(harness, testRunnerToken);
    await runner.next(frameOfType('runner-hello-accepted'));
    owner = createHausClient(harness, await harness.humans.mintSessionToken('user_voice_owner'));
    serverId = (
        await owner.trpc.server.create.mutate({ displayName: 'Voice HQ', slug: 'voice-hq' })
    ).id;
    await owner.trpc.member.updateProfile.mutate({
        description: null,
        displayName: 'Ada',
        handle: 'ada',
        serverId,
    });
    const [user] = await harness.sql`select id from users where auth_subject = 'user_voice_owner'`;
    ownerUserId = user.id;
    const inventory = {
        runtimes: [
            {
                id: 'claude',
                label: 'Claude',
                models: [{ id: 'claude-opus', label: 'Claude Opus' }],
            },
        ],
    };
    await harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values ('cmp_voiceaaaaaaaaaaa', ${serverId}, ${user.id}, ${'a'.repeat(64)}, ${inventory}::jsonb, 'healthy')
    `;
    agentId = (
        await createHomedAgent(owner, {
            computerId: 'cmp_voiceaaaaaaaaaaa',
            displayName: 'Scout',
            handle: 'scout',
            modelId: 'claude-opus',
            runtimeId: 'claude',
            serverId,
        })
    ).agent.id;
    chatId = (await openCaptainChat(owner, { agentId, serverId })).id;
    await harness.sql`update agents set effective_model_id = 'claude-opus' where id = ${agentId}`;
});

afterAll(async () => {
    runner?.close();
    owner?.close();
    await harness?.close();
    for (const socket of upstream.clients) {
        socket.terminate();
    }
    await new Promise<void>((resolve) => upstream.close(() => resolve()));
});

test('requires membership, private DM access, and the exact app protocol', async () => {
    await expect(rejectedCall(null)).resolves.toBe(403);
    const stranger = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_voice_stranger')
    );
    await stranger.trpc.server.create.mutate({ displayName: 'Stranger', slug: 'stranger' });
    await expect(rejectedCall(stranger.sessionToken)).resolves.toBe(403);
    await expect(rejectedCall(owner.sessionToken, appProtocolVersion + 1)).resolves.toBe(403);
    const channel = (await owner.trpc.chat.list.query({ serverId })).find(
        (chat) => chat.kind === 'channel'
    );
    expect(channel?.kind).toBe('channel');
    await expect(rejectedCall(owner.sessionToken, appProtocolVersion, channel?.id)).resolves.toBe(
        403
    );
    stranger.close();
});

test('delegates once into the unchanged Claude session, speaks committed replies, and closes on rotation', async () => {
    const events: JsonObject[] = [];
    const socket = openCall(owner.sessionToken);
    socket.on('message', (raw) => {
        events.push(JSON.parse(raw.toString()));
        notify();
    });
    socket.on('error', () => {});
    try {
        await waitFor(() => events.some((event) => event.type === 'ready'));
        const initial = (
            await harness.sql`select session_generation, desired_model_id from agents where id = ${agentId}`
        )[0];
        const created = captureTopic(messageCreatedTopic);
        const delegation = {
            type: 'session.delegation.created',
            delegation: { id: 'voice-test', target: 'client' },
        };
        provider.send(JSON.stringify(delegation));
        provider.send(
            JSON.stringify({
                type: 'session.input_transcript.delta',
                delta: 'Please review the launch copy.',
            })
        );
        provider.send(JSON.stringify(delegation));
        await created.next((event) => event.chatId === chatId);
        created.stop();
        expect(
            await harness.sql`
                select content, author_user_id = ${ownerUserId} as by_owner
                from chat_messages where chat_id = ${chatId}
            `
        ).toEqual([{ by_owner: true, content: 'Please review the launch copy.' }]);
        expect(
            await harness.sql`select id from agent_inbox where agent_id = ${agentId} and source <> 'greeting'`
        ).toHaveLength(1);
        expect(
            (
                await harness.sql`select session_generation, desired_model_id from agents where id = ${agentId}`
            )[0]
        ).toEqual(initial);
        await harness.sql`
            insert into chat_messages (id, server_id, chat_id, author_agent_id, content, nonce, sequence)
            values ('msg_voice_reply', ${serverId}, ${chatId}, ${agentId}, 'The launch copy needs a clearer headline.', 'reply', 2)
        `;
        await waitFor(() =>
            received.some(
                (event) =>
                    event.type === 'session.commentary.append' &&
                    event.content === 'The launch copy needs a clearer headline.'
            )
        );
        provider.send(JSON.stringify({ type: 'session.output_audio.delta', delta: 'AAA=' }));
        await waitFor(() =>
            events.some((event) => event.type === 'audio' && event.audio === 'AAA=')
        );
        socket.send(JSON.stringify({ type: 'mute', muted: true }));
        await waitFor(() => received.some((event) => event.type === 'session.input_audio.mute'));
        await harness.sql`update agents set session_generation = session_generation + 1 where id = ${agentId}`;
        await waitFor(() => events.some((event) => event.type === 'closed'));
        expect(events.some((event) => event.type === 'error')).toBe(true);
    } finally {
        socket.terminate();
    }
});

test('hangup gracefully closes the Live session', async () => {
    const events: JsonObject[] = [];
    const socket = openCall(owner.sessionToken);
    socket.on('message', (raw) => {
        events.push(JSON.parse(raw.toString()));
        notify();
    });
    socket.on('error', () => {});
    try {
        await waitFor(() => events.some((event) => event.type === 'ready'));
        socket.send(JSON.stringify({ type: 'close' }));
        await waitFor(() => events.some((event) => event.type === 'closed'));
        expect(received.some((event) => event.type === 'session.close')).toBe(true);
        expect(events.some((event) => event.type === 'error')).toBe(false);
    } finally {
        socket.terminate();
    }
});

test('Server shutdown releases an active call before tearing down its database', async () => {
    const events: JsonObject[] = [];
    const socket = openCall(owner.sessionToken);
    socket.on('message', (raw) => {
        events.push(JSON.parse(raw.toString()));
        notify();
    });
    socket.on('error', () => {});
    try {
        await waitFor(() => events.some((event) => event.type === 'ready'));
        const providerClosed = new Promise((resolve) => provider.once('close', resolve));
        await harness.restart();
        await providerClosed;
        expect(socket.readyState).toBe(WebSocket.CLOSED);
    } finally {
        socket.terminate();
    }
});

function openCall(token: string | null, protocol = appProtocolVersion, targetChat = chatId) {
    const url = new URL('/voice/call', harness.url);
    url.protocol = 'ws:';
    url.searchParams.set('serverId', serverId);
    url.searchParams.set('chatId', targetChat);
    const headers: [string, string][] = [
        ['Origin', harness.appOrigin],
        [appProtocolHeaders.productVersion, 'test'],
        [appProtocolHeaders.protocolVersion, String(protocol)],
    ];
    if (token) {
        headers.push(['authorization', `Bearer ${token}`]);
    }
    return new WebSocket(url, { headers: Object.fromEntries(headers) });
}

function isAddressInfo(address: AddressInfo | string | null): address is AddressInfo {
    return address !== null && typeof address === 'object';
}

function rejectedCall(token: string | null, protocol = appProtocolVersion, targetChat = chatId) {
    return new Promise<number>((resolve, reject) => {
        const socket = openCall(token, protocol, targetChat);
        socket.on('unexpected-response', (_, response) => {
            response.resume();
            socket.terminate();
            resolve(response.statusCode ?? 0);
        });
        socket.on('error', () => {});
        socket.on('open', () => {
            socket.terminate();
            reject(new Error('Unauthorized socket opened'));
        });
    });
}

function notify() {
    for (const check of arrivals) {
        check();
    }
}

function waitFor(check: () => boolean) {
    return new Promise<void>((resolve) => {
        const run = () => {
            if (check()) {
                arrivals.delete(run);
                resolve();
            }
        };
        arrivals.add(run);
        run();
    });
}
