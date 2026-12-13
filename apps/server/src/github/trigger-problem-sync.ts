import {
    type GithubTriggerEvents,
    type GithubTriggerProblem,
    githubTriggerEventPermission,
} from '@haus/api';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    githubInstallationsTable,
    githubTriggerConfigsTable,
    mcpConnectionsTable,
    triggersTable,
} from '../postgres/schema.ts';
import { readAgentsWithConnection } from '../server-mcp/project-grants.ts';
import {
    clearGithubTriggersProblem,
    type GithubTriggerProblemEntered,
    markGithubTriggersProblem,
} from './trigger-problems.ts';

export const githubAccessStaleMs = 24 * 60 * 60_000;

type InstallationRow = typeof githubInstallationsTable.$inferSelect;

export async function syncGithubTriggerProblems(
    tx: HausDatabase,
    input: { installation: InstallationRow; now: Date; triggerIds?: readonly string[] }
) {
    const { installation, now } = input;
    if (input.triggerIds?.length === 0) {
        return [] satisfies GithubTriggerProblemEntered[];
    }
    const triggers = await tx
        .select({
            events: githubTriggerConfigsTable.events,
            id: githubTriggerConfigsTable.triggerId,
            ownerAgentId: triggersTable.ownerAgentId,
            problem: githubTriggerConfigsTable.problem,
            repositoryIds: githubTriggerConfigsTable.repositoryIds,
        })
        .from(githubTriggerConfigsTable)
        .innerJoin(
            triggersTable,
            and(
                eq(triggersTable.serverId, githubTriggerConfigsTable.serverId),
                eq(triggersTable.id, githubTriggerConfigsTable.triggerId)
            )
        )
        .where(
            and(
                eq(githubTriggerConfigsTable.serverId, installation.serverId),
                eq(githubTriggerConfigsTable.installationRowId, installation.id),
                input.triggerIds
                    ? inArray(githubTriggerConfigsTable.triggerId, [...input.triggerIds])
                    : undefined,
                eq(triggersTable.status, 'armed'),
                isNull(triggersTable.deletedAt)
            )
        );
    if (triggers.length === 0) {
        return [] satisfies GithubTriggerProblemEntered[];
    }
    const facts = await connectionFacts(tx, installation);
    const desired = new Map<GithubTriggerProblem, string[]>();
    const clear: string[] = [];
    for (const trigger of triggers) {
        const problem = desiredProblem(installation, facts, trigger, now);
        if (problem === null) {
            if (trigger.problem !== null) {
                clear.push(trigger.id);
            }
        } else if (problem !== trigger.problem) {
            desired.set(problem, [...(desired.get(problem) ?? []), trigger.id]);
        }
    }
    await clearGithubTriggersProblem(tx, {
        now,
        serverId: installation.serverId,
        triggerIds: clear,
    });
    const entered: GithubTriggerProblemEntered[] = [];
    for (const [problem, triggerIds] of desired) {
        const marked = await markGithubTriggersProblem(tx, {
            now,
            problem,
            scope: { triggerIds },
            serverId: installation.serverId,
        });
        entered.push(...marked.entered);
    }
    return entered;
}

export async function syncArmedGithubTrigger(
    tx: HausDatabase,
    input: { now: Date; serverId: string; triggerId: string }
) {
    const [row] = await tx
        .select({ installation: githubInstallationsTable })
        .from(githubTriggerConfigsTable)
        .innerJoin(
            githubInstallationsTable,
            and(
                eq(githubInstallationsTable.serverId, githubTriggerConfigsTable.serverId),
                eq(githubInstallationsTable.id, githubTriggerConfigsTable.installationRowId)
            )
        )
        .where(
            and(
                eq(githubTriggerConfigsTable.serverId, input.serverId),
                eq(githubTriggerConfigsTable.triggerId, input.triggerId)
            )
        )
        .limit(1);
    if (!row) {
        return [] satisfies GithubTriggerProblemEntered[];
    }
    return await syncGithubTriggerProblems(tx, {
        installation: row.installation,
        now: input.now,
        triggerIds: [input.triggerId],
    });
}

interface ConnectionFacts {
    connected: boolean;
    grantedAgentIds: Set<string>;
}

export function desiredProblem(
    installation: Pick<
        InstallationRow,
        'accessSyncedAt' | 'accessibleRepositoryIds' | 'permissions' | 'status'
    >,
    facts: ConnectionFacts,
    trigger: { events: GithubTriggerEvents; ownerAgentId: string; repositoryIds: number[] },
    now: Date
) {
    if (installation.status === 'removed') {
        return 'installation_removed' satisfies GithubTriggerProblem | null;
    }
    if (installation.status === 'suspended') {
        return 'installation_suspended' satisfies GithubTriggerProblem | null;
    }
    const accessAge = installation.accessSyncedAt
        ? now.getTime() - installation.accessSyncedAt.getTime()
        : Number.POSITIVE_INFINITY;
    if (!facts.connected || accessAge > githubAccessStaleMs) {
        return 'sign_in_required' satisfies GithubTriggerProblem | null;
    }
    if (!facts.grantedAgentIds.has(trigger.ownerAgentId)) {
        return 'agent_access_revoked' satisfies GithubTriggerProblem | null;
    }
    const missingPermission = trigger.events.some(
        (entry) => !installation.permissions[githubTriggerEventPermission[entry.event]]
    );
    if (missingPermission) {
        return 'permissions_missing' satisfies GithubTriggerProblem | null;
    }
    const accessible = new Set(installation.accessibleRepositoryIds);
    if (trigger.repositoryIds.some((id) => !accessible.has(id))) {
        return 'repositories_unavailable' satisfies GithubTriggerProblem | null;
    }
    return null;
}

async function connectionFacts(tx: HausDatabase, installation: InstallationRow) {
    if (!installation.connectionId) {
        return { connected: false, grantedAgentIds: new Set() } satisfies ConnectionFacts;
    }
    const [connection] = await tx
        .select({ connected: mcpConnectionsTable.connected })
        .from(mcpConnectionsTable)
        .where(
            and(
                eq(mcpConnectionsTable.serverId, installation.serverId),
                eq(mcpConnectionsTable.id, installation.connectionId)
            )
        )
        .limit(1);
    return {
        connected: connection?.connected ?? false,
        grantedAgentIds: await readAgentsWithConnection(tx, {
            connectionId: installation.connectionId,
            serverId: installation.serverId,
        }),
    } satisfies ConnectionFacts;
}
