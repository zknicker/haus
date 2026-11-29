import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, computersTable } from '../postgres/schema.ts';
import { readTaskSession } from './task-access.ts';

type Reader = Pick<HausDatabase, 'select'>;

export type AgentAccess = 'allowed' | 'no-access' | 'task-machine-only';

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
    if (task && task.computerId !== input.computerId) {
        const access: AgentAccess = 'task-machine-only';
        return access;
    }
    const allowed = task ? !task.archived : await captainAllowedOn(db, input);
    const access: AgentAccess = allowed ? 'allowed' : 'no-access';
    return access;
}

export async function readAccessibleComputerIds(
    db: Reader,
    input: { agentId: string; serverId: string }
) {
    const task = await readTaskSession(db, input);
    if (task) {
        return new Set(task.archived ? [] : [task.computerId]);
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
            kind: agentsTable.kind,
            retiredAt: agentsTable.retiredAt,
            serverId: agentsTable.serverId,
        })
        .from(computersTable)
        .innerJoin(agentsTable, eq(agentsTable.serverId, computersTable.serverId))
        .where(eq(computersTable.id, computerId));
    const barred: { agentId: string; serverId: string }[] = [];
    for (const { agentId, kind, retiredAt, serverId } of rows) {
        const access = await readAgentAccess(db, { agentId, computerId, serverId });
        const offMachine = kind === 'task' && access === 'task-machine-only';
        if (!offMachine && (retiredAt !== null || access !== 'allowed')) {
            barred.push({ agentId, serverId });
        }
    }
    return barred;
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
