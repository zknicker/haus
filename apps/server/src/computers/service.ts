import { createHash } from 'node:crypto';
import {
    type ComputerSystemEvent,
    type ComputerUpdateProgress,
    computerProtocolVersion,
} from '@haus/api';
import { and, eq, ne, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { computerSystemEventsTable, computersTable } from '../postgres/schema.ts';
import type { ComputerHandshake } from './contracts.ts';
import { handshakeUpdateColumns } from './handshake-update.ts';
import { ComputerSetupDeniedError } from './setup-error.ts';
import { pruneComputerSystemEvents } from './system-events.ts';

export { ComputerSetupDeniedError } from './setup-error.ts';
export { listComputerSystemEvents, recordComputerManagementEvents } from './system-events.ts';

export function hashComputerSecret(value: string) {
    return createHash('sha256').update(value).digest('hex');
}

export async function validateComputerCredential(
    db: HausDatabase,
    input: { credentialHash: string; serverId: string }
) {
    const [computer] = await db
        .select({ id: computersTable.id })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, input.serverId),
                eq(computersTable.credentialHash, input.credentialHash)
            )
        )
        .limit(1);
    if (!computer) {
        throw new ComputerSetupDeniedError(
            'Computer credential was rejected. Open the App to manage this attachment.',
            'computer_machine_unlinked'
        );
    }
    return computer;
}

export async function reportComputerHandshake(
    db: HausDatabase,
    computer: { id: string; serverId: string },
    handshake: ComputerHandshake
) {
    const { update, ...facts } = handshake;
    const compatible = handshake.protocolVersion === computerProtocolVersion;
    const connectedAt = new Date();
    const connectionGeneration = createOpaqueId('ccn');
    await db.transaction(async (tx) => {
        await tx
            .update(computersTable)
            .set({
                ...facts,
                connectionGeneration,
                health: compatible ? handshake.health : 'update-required',
                lastConnectedAt: connectedAt,
                ...(await handshakeUpdateColumns(tx, computer.id, update, connectedAt)),
            })
            .where(eq(computersTable.id, computer.id));
        await tx.insert(computerSystemEventsTable).values({
            computerId: computer.id,
            id: createOpaqueId('cse'),
            occurredAt: connectedAt,
            serverId: computer.serverId,
            type: 'connected',
        });
        await pruneComputerSystemEvents(tx, computer.id);
    });
    return { ...computer, connectionGeneration };
}

export async function resolveComputerCredential(db: HausDatabase, credentialHash: string) {
    const [computer] = await db
        .select({ id: computersTable.id, serverId: computersTable.serverId })
        .from(computersTable)
        .where(eq(computersTable.credentialHash, credentialHash))
        .limit(1);
    if (!computer) {
        throw new ComputerSetupDeniedError('Computer credential was rejected.');
    }
    return computer;
}

export async function reportComputerUpdateProgress(
    db: HausDatabase,
    computerId: string,
    update: ComputerUpdateProgress
) {
    if (update.phase === 'idle') {
        return false;
    }
    await db
        .update(computersTable)
        .set({
            updateDetail: update.detail,
            updateDownloadedBytes: update.downloadedBytes,
            updateFailedPhase: update.failedPhase,
            updatePhase: update.phase,
            updateActiveAgentCount: update.activeAgentCount,
            updateTargetVersion: update.targetVersion,
            updateTotalBytes: update.totalBytes,
            updateUpdatedAt: new Date(),
        })
        .where(eq(computersTable.id, computerId));
    return true;
}

export async function markComputerOffline(
    db: HausDatabase,
    computerId: string,
    connectionGeneration: string,
    reason: Extract<ComputerSystemEvent, { type: 'disconnected' }>['reason']
) {
    await db.transaction(async (tx) => {
        const [computer] = await tx
            .update(computersTable)
            .set({ connectionGeneration: null, disconnectedAt: sql`now()`, health: 'offline' })
            .where(
                and(
                    eq(computersTable.id, computerId),
                    eq(computersTable.connectionGeneration, connectionGeneration)
                )
            )
            .returning({ serverId: computersTable.serverId });
        if (!computer) {
            return;
        }
        await tx.insert(computerSystemEventsTable).values({
            computerId,
            id: createOpaqueId('cse'),
            occurredAt: new Date(),
            reason,
            serverId: computer.serverId,
            type: 'disconnected',
        });
        await pruneComputerSystemEvents(tx, computerId);
    });
}

export async function markAllComputersOffline(db: HausDatabase) {
    await db.transaction(async (tx) => {
        const connected = await tx
            .update(computersTable)
            .set({ connectionGeneration: null, disconnectedAt: sql`now()`, health: 'offline' })
            .where(ne(computersTable.health, 'offline'))
            .returning({ id: computersTable.id, serverId: computersTable.serverId });
        if (connected.length > 0) {
            await tx.insert(computerSystemEventsTable).values(
                connected.map((computer) => ({
                    computerId: computer.id,
                    id: createOpaqueId('cse'),
                    occurredAt: new Date(),
                    reason: 'server-restarted' as const,
                    serverId: computer.serverId,
                    type: 'disconnected' as const,
                }))
            );
            for (const computer of connected) {
                await pruneComputerSystemEvents(tx, computer.id);
            }
        }
    });
}
