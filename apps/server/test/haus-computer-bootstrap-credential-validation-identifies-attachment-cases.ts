import { expect, test } from 'bun:test';
import { computerBootstrapProtocolVersion, computerProtocolVersion } from '@haus/api';
import { computerUpdatedTopic } from '../src/realtime/topics.ts';
import { drainComputerFrames } from './computer-frame-drain.ts';
import {
    serverId,
    computerId,
    credential,
    oldCredential,
    digest,
    computerSocketUrl,
    opened,
    message,
    closed,
    suiteState,
} from './haus-computer-bootstrap.fixture.ts';
import { captureTopic } from './realtime-capture.ts';

export function registerCredentialValidationIdentifiesAttachmentCases() {
    test('credential validation identifies an attachment removed from its Server', async () => {
        const response = await fetch(new URL('/computer/validate', suiteState.harness.url), {
            body: JSON.stringify({
                credentialHash: digest('unlinked-computer-credential'),
                serverId,
            }),
            headers: { 'content-type': 'application/json' },
            method: 'POST',
        });

        expect(response.status).toBe(403);
        expect(await response.json()).toEqual({
            code: 'computer_machine_unlinked',
            error: 'Computer credential was rejected. Open the App to manage this attachment.',
        });
    });

    test('preceding Computer protocol remains connected only for update progress', async () => {
        const socket = new WebSocket(computerSocketUrl());
        await opened(socket);
        socket.send(
            JSON.stringify({
                architecture: 'arm64',
                bootstrapProtocolVersion: computerBootstrapProtocolVersion,
                credential,
                health: 'healthy',
                operatingSystem: 'darwin',
                productVersion: '0.9.0',
                protocolVersion: computerProtocolVersion - 1,
                type: 'bootstrap',
                update: {
                    activeAgentCount: null,
                    detail: null,
                    downloadedBytes: null,
                    failedPhase: null,
                    phase: 'idle',
                    targetVersion: null,
                    totalBytes: null,
                    updatedAt: '2026-07-27T12:00:00.000Z',
                },
            })
        );

        expect(await message(socket)).toEqual({
            mode: 'update-required',
            type: 'bootstrap-accepted',
        });
        expect(socket.readyState).toBe(WebSocket.OPEN);
        const updates = captureTopic(computerUpdatedTopic);
        socket.send(
            JSON.stringify({
                type: 'update-progress',
                update: {
                    activeAgentCount: 2,
                    detail: 'Waiting for active Agents to finish.',
                    downloadedBytes: null,
                    failedPhase: null,
                    phase: 'waiting-for-agents',
                    targetVersion: '1.1.0',
                    totalBytes: null,
                    updatedAt: '2026-07-27T12:01:00.000Z',
                },
            })
        );
        await updates.next((event) => event.computerId === computerId);
        updates.stop();
        expect(
            await suiteState.harness.sql`
            select health, update_phase, update_target_version
            from computers where id = ${computerId}
        `
        ).toEqual([
            {
                health: 'update-required',
                update_phase: 'waiting-for-agents',
                update_target_version: '1.1.0',
            },
        ]);
        socket.close();
    });

    test('a Computer without stable bootstrap fails closed', async () => {
        const socket = new WebSocket(computerSocketUrl());
        await opened(socket);
        socket.send(
            JSON.stringify({
                architecture: 'arm64',
                credential: oldCredential,
                health: 'healthy',
                operatingSystem: 'darwin',
                productVersion: '0.8.0',
                protocolVersion: 1,
                type: 'hello',
            })
        );
        expect(await closed(socket)).toBe(4403);
    });

    test('a compatible Computer reports its name through versioned inventory', async () => {
        const socket = new WebSocket(computerSocketUrl());
        await opened(socket);
        socket.send(
            JSON.stringify({
                architecture: 'arm64',
                bootstrapProtocolVersion: computerBootstrapProtocolVersion,
                credential,
                health: 'healthy',
                operatingSystem: 'darwin',
                productVersion: '1.1.5',
                protocolVersion: computerProtocolVersion,
                type: 'bootstrap',
                update: {
                    detail: null,
                    phase: 'idle',
                    targetVersion: null,
                    updatedAt: '2026-07-29T20:00:00.000Z',
                },
            })
        );
        expect(await message(socket)).toEqual({
            mode: 'ordinary',
            type: 'bootstrap-accepted',
        });
        socket.send(JSON.stringify({ type: 'heartbeat-negotiate' }));
        expect(await message(socket)).toEqual({
            intervalMs: 30_000,
            timeoutMs: 60_000,
            type: 'heartbeat-configuration',
        });
        socket.send(JSON.stringify({ id: 0, type: 'heartbeat' }));
        expect(await message(socket)).toEqual({ id: 0, type: 'heartbeat-ack' });
        socket.send(
            JSON.stringify({
                events: [
                    {
                        command: 'restart',
                        id: 'cse_1234567890123456',
                        occurredAt: '2026-08-28T12:00:00.000Z',
                        type: 'management-command',
                    },
                ],
                type: 'system-event-report',
            })
        );
        socket.send(
            JSON.stringify({
                events: [
                    {
                        command: 'restart',
                        id: 'cse_1234567890123456',
                        occurredAt: '2026-08-28T12:00:00.000Z',
                        type: 'management-command',
                    },
                ],
                type: 'system-event-report',
            })
        );
        socket.send(
            JSON.stringify({
                agents: [],
                inventory: {
                    name: "Zach's MacBook Pro",
                    runtimes: [],
                },
                type: 'report',
            })
        );

        await drainComputerFrames(socket);
        expect(
            await suiteState.harness.sql`
            select reported_inventory ->> 'name' as name
            from computers where id = ${computerId}
        `
        ).toEqual([{ name: "Zach's MacBook Pro" }]);
        expect(
            await suiteState.harness.sql`
            select command, event_type from computer_system_events
            where id = 'cse_1234567890123456'
        `
        ).toEqual([{ command: 'restart', event_type: 'management-command' }]);
        socket.close();
    });
}
