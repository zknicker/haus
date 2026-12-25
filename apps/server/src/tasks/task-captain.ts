import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { TaskInvariantError } from './task-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function requireStartCaptain(
    db: Reader,
    input: { captainId: string; serverId: string }
) {
    if (!(await isActiveCaptain(db, input))) {
        throw new TaskInvariantError(
            'That Captain is not active on this Server, so no Task started.'
        );
    }
    return input.captainId;
}

export async function isActiveCaptain(db: Reader, input: { captainId: string; serverId: string }) {
    const captains = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.captainId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    return captains.length > 0;
}
