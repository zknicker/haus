import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { computerBootstrapProtocolVersion, computerProtocolVersion } from '@haus/api';
import { computerUpdatedTopic } from '../src/realtime/topics.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { openSilentComputerSocket } from './raw-computer-socket.ts';
import { captureTopic } from './realtime-capture.ts';

let harness: HausServerHarness;
const userId = 'usr_liveness00000000';
const serverId = 'srv_liveness00000000';
const silentComputerId = 'cmp_silentliveness00';
const closingComputerId = 'cmp_closingliveness0';
const silentCredential = 'silent-computer-liveness-credential-0';
const closingCredential = 'closing-computer-liveness-credential';
const liveness = { intervalMs: 50, probeTimeoutMs: 3000, timeoutMs: 250 };

beforeAll(async () => {
    harness = await startHausServerHarness({ computerSocketLiveness: liveness });
    await harness.sql`
        insert into users (id, auth_subject) values (${userId}, 'cf_liveness_user')
    `;
    await harness.sql`
        insert into servers (id, slug, display_name)
        values (${serverId}, 'liveness-test', 'Liveness Test')
    `;
    await harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_liveness00000000', ${serverId}, ${userId}, 'owner')
    `;
    await harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash)
        values
            (${silentComputerId}, ${serverId}, ${userId}, ${digest(silentCredential)}),
            (${closingComputerId}, ${serverId}, ${userId}, ${digest(closingCredential)})
    `;
});

afterAll(async () => {
    await harness?.close();
});

test('a silently vanished Computer that never negotiated a heartbeat is reaped offline', async () => {
    const updates = captureTopic(computerUpdatedTopic);
    const announced = () => updates.next((event) => event.computerId === silentComputerId);
    const silent = await openSilentComputerSocket(computerSocketUrl());
    silent.send(bootstrap(silentCredential, computerProtocolVersion - 1));
    await announced();
    expect(await health(silentComputerId)).toBe('update-required');

    await silent.ended;
    await announced();
    updates.stop();
    expect(await health(silentComputerId)).toBe('offline');
    expect(await systemEvents(silentComputerId)).toEqual([
        { event_type: 'connected', reason: null },
        { event_type: 'disconnected', reason: 'heartbeat-timeout' },
    ]);
});

test('a socket closed mid-handshake never stays healthy or blocks reconnection', async () => {
    const closing = await openSilentComputerSocket(computerSocketUrl());
    closing.closeAfter(bootstrap(closingCredential, computerProtocolVersion));
    await closing.ended;

    const updates = captureTopic(computerUpdatedTopic);
    const announced = () => updates.next((event) => event.computerId === closingComputerId);
    const socket = new WebSocket(computerSocketUrl());
    await opened(socket);
    socket.send(bootstrap(closingCredential, computerProtocolVersion));
    expect(await message(socket)).toEqual({ mode: 'ordinary', type: 'bootstrap-accepted' });
    await announced();
    expect(await health(closingComputerId)).toBe('healthy');
    socket.close();
    await announced();
    updates.stop();
    expect(await health(closingComputerId)).toBe('offline');
    expect(await systemEvents(closingComputerId)).toEqual([
        { event_type: 'connected', reason: null },
        { event_type: 'disconnected', reason: 'socket-closed' },
    ]);
});

async function systemEvents(computerId: string) {
    return await harness.sql`
        select event_type, reason from computer_system_events
        where computer_id = ${computerId} order by occurred_at, id
    `;
}

function bootstrap(credential: string, protocolVersion: number) {
    return JSON.stringify({
        architecture: 'arm64',
        bootstrapProtocolVersion: computerBootstrapProtocolVersion,
        credential,
        health: 'healthy',
        operatingSystem: 'darwin',
        productVersion: '1.0.0',
        protocolVersion,
        type: 'bootstrap',
        update: {
            detail: null,
            phase: 'idle',
            targetVersion: null,
            updatedAt: '2026-10-01T12:00:00.000Z',
        },
    });
}

async function health(computerId: string) {
    const [row] = (await harness.sql`
        select health from computers where id = ${computerId}
    `) as { health: string }[];
    return row?.health;
}

function digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
}

function computerSocketUrl() {
    const url = new URL('/computer/attachment', harness.url);
    url.protocol = 'ws:';
    return url;
}

function opened(socket: WebSocket) {
    return new Promise<void>((resolve, reject) => {
        socket.addEventListener('open', () => resolve(), { once: true });
        socket.addEventListener('error', () => reject(new Error('socket failed')), {
            once: true,
        });
    });
}

function message(socket: WebSocket) {
    return new Promise<unknown>((resolve) => {
        socket.addEventListener('message', (event) => resolve(JSON.parse(String(event.data))), {
            once: true,
        });
    });
}
