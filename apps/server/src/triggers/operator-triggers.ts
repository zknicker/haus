import type { GithubTriggerConfigInput, Trigger, TriggerStatus } from '@haus/api';
import { and, asc, eq, isNull } from 'drizzle-orm';
import type { GithubApiTransport } from '../github/github-api.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { serverMembershipsTable, triggersTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { updateGithubTriggerRow } from './github-trigger-writes.ts';
import { TriggerAccessDeniedError, type TriggerClock } from './trigger-model.ts';
import { listTriggerFires, readTrigger, triggerRows, viewTrigger } from './trigger-queries.ts';
import {
    deleteTriggerRow,
    rotateTriggerSecretRow,
    setTriggerStatusRow,
    updateTriggerRow,
} from './trigger-writes.ts';

export interface TriggerAuthoringServices {
    githubTransport: GithubApiTransport;
}

export interface OperatorTriggerInput {
    origin: string;
    serverId: string;
    triggerId: string;
}

export async function requireTriggerOperator(
    db: Pick<HausDatabase, 'select'>,
    member: HausUser | null,
    serverId: string
) {
    const server = await requireServerMembership(db, member, serverId);
    if (!member || (server.role !== 'owner' && server.role !== 'admin')) {
        throw new TriggerAccessDeniedError();
    }
    return member;
}

export async function readOperatorHandle(
    db: Pick<HausDatabase, 'select'>,
    input: { serverId: string; userId: string }
) {
    const [membership] = await db
        .select({ handle: serverMembershipsTable.handle })
        .from(serverMembershipsTable)
        .where(
            and(
                eq(serverMembershipsTable.serverId, input.serverId),
                eq(serverMembershipsTable.userId, input.userId),
                isNull(serverMembershipsTable.revokedAt)
            )
        )
        .limit(1);
    return membership?.handle ?? null;
}

export async function listOperatorTriggers(
    db: HausDatabase,
    member: HausUser | null,
    input: { agentId?: string; origin: string; serverId: string; status?: TriggerStatus }
) {
    await requireTriggerOperator(db, member, input.serverId);
    const rows = await triggerRows(db)
        .where(
            and(
                eq(triggersTable.serverId, input.serverId),
                input.agentId ? eq(triggersTable.ownerAgentId, input.agentId) : undefined,
                input.status ? eq(triggersTable.status, input.status) : undefined,
                isNull(triggersTable.deletedAt)
            )
        )
        .orderBy(asc(triggersTable.createdAt), asc(triggersTable.id));
    return rows.map((row) => viewTrigger(row, input.origin));
}

export async function listOperatorTriggerRuns(
    db: HausDatabase,
    member: HausUser | null,
    input: OperatorTriggerInput
) {
    await requireTriggerOperator(db, member, input.serverId);
    await readTrigger(db, input);
    return await listTriggerFires(db, {
        limit: 100,
        serverId: input.serverId,
        triggerId: input.triggerId,
    });
}

export async function setOperatorTriggerStatus(
    db: HausDatabase,
    member: HausUser | null,
    input: OperatorTriggerInput & { status: TriggerStatus },
    clock: TriggerClock
) {
    return await setTriggerStatusRow(db, input, operatorCheck(member, input), clock);
}

export async function updateOperatorTrigger(
    db: HausDatabase,
    member: HausUser | null,
    input: OperatorTriggerInput & {
        github?: GithubTriggerConfigInput;
        instruction?: string | null;
        title?: string;
    },
    clock: TriggerClock,
    services: TriggerAuthoringServices
) {
    if (input.github !== undefined) {
        await requireTriggerOperator(db, member, input.serverId);
        return {
            trigger: await updateGithubTriggerRow(
                { db, transport: services.githubTransport },
                { ...input, github: input.github },
                operatorCheck(member, input),
                clock
            ),
        } satisfies { trigger: Trigger };
    }
    return {
        trigger: await updateTriggerRow(db, input, operatorCheck(member, input), clock),
    } satisfies { trigger: Trigger };
}

export async function rotateOperatorTriggerSecret(
    db: HausDatabase,
    member: HausUser | null,
    input: OperatorTriggerInput,
    clock: TriggerClock
) {
    return await rotateTriggerSecretRow(db, input, operatorCheck(member, input), clock);
}

export async function deleteOperatorTrigger(
    db: HausDatabase,
    member: HausUser | null,
    input: OperatorTriggerInput,
    clock: TriggerClock
) {
    await deleteTriggerRow(db, input, operatorCheck(member, input), clock);
    return { deleted: true, id: input.triggerId } satisfies { deleted: true; id: string };
}

function operatorCheck(member: HausUser | null, input: { serverId: string }) {
    return async (tx: HausDatabase) => await requireTriggerOperator(tx, member, input.serverId);
}
