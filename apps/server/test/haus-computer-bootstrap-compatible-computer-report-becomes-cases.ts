import { expect, test } from 'bun:test';
import { computerBootstrapProtocolVersion, computerProtocolVersion } from '@haus/api';
import { drainComputerFrames } from './computer-frame-drain.ts';
import {
    usageComputerId,
    idleComputerId,
    usageCredential,
    idleCredential,
    computerSocketUrl,
    opened,
    message,
    suiteState,
} from './haus-computer-bootstrap.fixture.ts';

export function registerCompatibleComputerReportBecomesCases() {
    test('a compatible Computer report becomes the durable Server usage snapshot', async () => {
        const socket = new WebSocket(computerSocketUrl());
        await opened(socket);
        socket.send(
            JSON.stringify({
                architecture: 'arm64',
                bootstrapProtocolVersion: computerBootstrapProtocolVersion,
                credential: usageCredential,
                health: 'healthy',
                operatingSystem: 'darwin',
                productVersion: '1.1.0',
                protocolVersion: computerProtocolVersion,
                type: 'bootstrap',
                update: {
                    detail: null,
                    phase: 'idle',
                    targetVersion: null,
                    updatedAt: '2026-07-28T20:00:00.000Z',
                },
            })
        );
        expect(await message(socket)).toEqual({
            mode: 'ordinary',
            type: 'bootstrap-accepted',
        });

        socket.send(
            JSON.stringify({
                type: 'usage-report',
                usage: {
                    capturedAt: '2026-07-28T20:00:00.000Z',
                    claude: {
                        error: { code: 'auth', message: 'Not signed in', name: 'UsageError' },
                        provider: 'claude',
                        status: 'error',
                    },
                    codex: {
                        error: { code: 'auth', message: 'Not signed in', name: 'UsageError' },
                        provider: 'codex',
                        status: 'error',
                    },
                    connectedProviders: [],
                    grok: {
                        error: { code: 'auth', message: 'Not signed in', name: 'UsageError' },
                        provider: 'grok',
                        status: 'error',
                    },
                    openRouter: {
                        error: null,
                        overview: {
                            days: 30,
                            keys: [],
                            message: 'Not configured',
                            note: null,
                            series: [],
                            status: 'unconfigured',
                            totalByokUsageUsd: 0,
                            totalRequests: 0,
                            totalUsageUsd: 0,
                        },
                        status: 'ok',
                    },
                },
            })
        );

        await drainComputerFrames(socket);
        expect(
            await suiteState.harness.sql`
            select usage_snapshot ->> 'capturedAt' as captured_at,
                usage_reported_at is not null as reported
            from computers where id = ${usageComputerId}
        `
        ).toEqual([{ captured_at: '2026-07-28T20:00:00.000Z', reported: true }]);
        socket.close();
    });

    test('idle progress does not erase Server-owned update state', async () => {
        const socket = new WebSocket(computerSocketUrl());
        await opened(socket);
        socket.send(
            JSON.stringify({
                architecture: 'arm64',
                bootstrapProtocolVersion: computerBootstrapProtocolVersion,
                credential: idleCredential,
                health: 'healthy',
                operatingSystem: 'darwin',
                productVersion: '1.1.1',
                protocolVersion: computerProtocolVersion,
                type: 'bootstrap',
                update: {
                    detail: null,
                    phase: 'idle',
                    targetVersion: null,
                    updatedAt: '2026-07-29T16:00:00.000Z',
                },
            })
        );
        expect(await message(socket)).toEqual({
            mode: 'ordinary',
            type: 'bootstrap-accepted',
        });
        await suiteState.harness.sql`
        update computers
        set update_phase = 'available',
            update_target_version = '1.1.2',
            update_detail = 'Haus Computer 1.1.2 is available.'
        where id = ${idleComputerId}
    `;

        socket.send(
            JSON.stringify({
                type: 'update-progress',
                update: {
                    detail: null,
                    phase: 'idle',
                    targetVersion: null,
                    updatedAt: '2026-07-29T16:00:01.000Z',
                },
            })
        );
        await drainComputerFrames(socket);

        const [row] = (await suiteState.harness.sql`
        select update_detail, update_phase, update_target_version
        from computers where id = ${idleComputerId}
    `) as {
            update_detail: string;
            update_phase: string;
            update_target_version: string;
        }[];
        expect(row).toEqual({
            update_detail: 'Haus Computer 1.1.2 is available.',
            update_phase: 'available',
            update_target_version: '1.1.2',
        });
        socket.close();
    });
}
