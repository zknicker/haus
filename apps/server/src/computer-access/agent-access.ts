import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, computersTable } from '../postgres/schema.ts';
import { readTaskSession } from './task-access.ts';

type Reader = Pick<HausDatabase, 'select'>;

export type AgentAccess = 'allowed' | 'no-access';

export async function isAgentAllowedOn(
    db: Reader,
    input: { agentId: string; computerId: string; serverId: string }
) {
    return (await readAgentAccess(db, input)) === 'allowed';
}

export async function readAgentAccess(
    db: Reader,
    input: { agentId: string; computerId: string; serverId: string }
) {
    const task = await readTaskSession(db, input);
    const allowed = task ? await taskAllowedOn(db, task, input) : await captainAllowedOn(db, input);
    const access: AgentAccess = allowed ? 'allowed' : 'no-access';
    return access;
}

export async function readAccessibleComputerIds(
    db: Reader,
    input: { agentId: string; serverId: string }
) {
    const task = await readTaskSession(db, input);
    if (task) {
        if (task.archived) {
            return new Set<string>();
        }
        const rows = await db
            .select({
                computerId: computersTable.id,
                scope: computersTable.agentAccessScope,
            })
            .from(computersTable)
            .where(eq(computersTable.serverId, input.serverId));
        return new Set(
            rows
                .filter((row) => reaches({ ...row, machineId: task.computerId }))
                .map(({ computerId }) => computerId)
        );
    }
    const rows = await db
        .select({
            computerId: computersTable.id,
            machineId: agentsTable.computerId,
            scope: computersTable.agentAccessScope,
        })
        .from(computersTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, computersTable.serverId),
                eq(agentsTable.id, input.agentId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .where(eq(computersTable.serverId, input.serverId));
    return new Set(rows.filter(reaches).map(({ computerId }) => computerId));
}

export async function readAgentsBarredFrom(db: Reader, computerId: string) {
    const rows = await db
        .select({
            agentId: agentsTable.id,
            retiredAt: agentsTable.retiredAt,
            serverId: agentsTable.serverId,
        })
        .from(computersTable)
        .innerJoin(agentsTable, eq(agentsTable.serverId, computersTable.serverId))
        .where(eq(computersTable.id, computerId));
    const barred: { agentId: string; serverId: string }[] = [];
    for (const { agentId, retiredAt, serverId } of rows) {
        const access = await readAgentAccess(db, { agentId, computerId, serverId });
        if (retiredAt !== null || access !== 'allowed') {
            barred.push({ agentId, serverId });
        }
    }
    return barred;
}

async function taskAllowedOn(
    db: Reader,
    task: { archived: boolean; computerId: string },
    input: { computerId: string; serverId: string }
) {
    if (task.archived) {
        return false;
    }
    if (task.computerId === input.computerId) {
        return true;
    }
    const [computer] = await db
        .select({ scope: computersTable.agentAccessScope })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, input.serverId),
                eq(computersTable.id, input.computerId)
            )
        )
        .limit(1);
    return computer?.scope === 'shared';
}

async function captainAllowedOn(
    db: Reader,
    input: { agentId: string; computerId: string; serverId: string }
) {
    const [row] = await db
        .select({
            computerId: computersTable.id,
            machineId: agentsTable.computerId,
            scope: computersTable.agentAccessScope,
        })
        .from(agentsTable)
        .innerJoin(
            computersTable,
            and(
                eq(computersTable.serverId, agentsTable.serverId),
                eq(computersTable.id, input.computerId)
            )
        )
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.agentId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    return row ? reaches(row) : false;
}

function reaches(row: { computerId: string; machineId: string | null; scope: string }) {
    return row.machineId === row.computerId || row.scope === 'shared';
}
