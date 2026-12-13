import type { ComputerManagementEvent, ComputerSystemEvent } from '@haus/api';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { computerSystemEventsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { ComputerSetupDeniedError } from './setup-error.ts';

export async function listComputerSystemEvents(
    db: HausDatabase,
    member: HausUser | null,
    input: { computerId: string; page: number; serverId: string }
) {
    const server = await requireServerMembership(db, member, input.serverId);
    if (server.role !== 'owner' && server.role !== 'admin') {
        throw new ComputerSetupDeniedError('Only a Server Owner or Admin can view Computer logs.');
    }
    const pageSize = 6;
    const eventScope = and(
        eq(computerSystemEventsTable.serverId, input.serverId),
        eq(computerSystemEventsTable.computerId, input.computerId)
    );
    const [[countRow], [disconnectCountRow], events] = await Promise.all([
        db
            .select({ total: sql<number>`count(*)::int` })
            .from(computerSystemEventsTable)
            .where(eventScope),
        db
            .select({ total: sql<number>`count(*)::int` })
            .from(computerSystemEventsTable)
            .where(
                and(
                    eventScope,
                    eq(computerSystemEventsTable.type, 'disconnected'),
                    gte(computerSystemEventsTable.occurredAt, new Date(Date.now() - 5 * 60_000))
                )
            ),
        db
            .select({
                command: computerSystemEventsTable.command,
                id: computerSystemEventsTable.id,
                occurredAt: computerSystemEventsTable.occurredAt,
                reason: computerSystemEventsTable.reason,
                type: computerSystemEventsTable.type,
            })
            .from(computerSystemEventsTable)
            .where(eventScope)
            .orderBy(
                desc(computerSystemEventsTable.occurredAt),
                desc(computerSystemEventsTable.recordedAt),
                desc(computerSystemEventsTable.id)
            )
            .limit(pageSize)
            .offset((input.page - 1) * pageSize),
    ]);
    return {
        events: events.map((event) => {
            const occurredAt = event.occurredAt.toISOString();
            if (event.type === 'management-command' && event.command) {
                return {
                    command: event.command,
                    id: event.id,
                    occurredAt,
                    type: event.type,
                } satisfies ComputerSystemEvent;
            }
            if (event.type === 'disconnected' && event.reason) {
                return {
                    id: event.id,
                    occurredAt,
                    reason: event.reason,
                    type: event.type,
                } satisfies ComputerSystemEvent;
            }
            return { id: event.id, occurredAt, type: 'connected' } satisfies ComputerSystemEvent;
        }),
        hasFrequentDisconnects: (disconnectCountRow?.total ?? 0) >= 5,
        page: input.page,
        pageSize,
        total: countRow?.total ?? 0,
    };
}

export async function recordComputerManagementEvents(
    db: HausDatabase,
    computerId: string,
    serverId: string,
    events: ComputerManagementEvent[]
) {
    const latestAcceptedTime = Date.now() + 5 * 60_000;
    const acceptedEvents = events.filter(
        (event) => Date.parse(event.occurredAt) <= latestAcceptedTime
    );
    if (acceptedEvents.length === 0) {
        return false;
    }
    return await db.transaction(async (tx) => {
        const inserted = await tx
            .insert(computerSystemEventsTable)
            .values(
                acceptedEvents.map((event) => ({
                    command: event.command,
                    computerId,
                    id: event.id,
                    occurredAt: new Date(event.occurredAt),
                    serverId,
                    type: event.type,
                }))
            )
            .onConflictDoNothing({ target: computerSystemEventsTable.id })
            .returning({ id: computerSystemEventsTable.id });
        await pruneComputerSystemEvents(tx, computerId);
        return inserted.length > 0;
    });
}

export async function pruneComputerSystemEvents(
    db: Parameters<Parameters<HausDatabase['transaction']>[0]>[0],
    computerId: string
) {
    await db.execute(sql`
        delete from ${computerSystemEventsTable}
        where ${computerSystemEventsTable.computerId} = ${computerId}
          and ${computerSystemEventsTable.id} not in (
              select ${computerSystemEventsTable.id}
              from ${computerSystemEventsTable}
              where ${computerSystemEventsTable.computerId} = ${computerId}
              order by ${computerSystemEventsTable.occurredAt} desc,
                       ${computerSystemEventsTable.recordedAt} desc,
                       ${computerSystemEventsTable.id} desc
              limit 1000
          )
    `);
}
