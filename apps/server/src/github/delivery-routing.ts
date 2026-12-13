import { type GithubTriggerEventName, githubTriggerEventsSchema } from '@haus/api';
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    githubInstallationsTable,
    githubTriggerConfigsTable,
    mcpConnectionsTable,
    triggersTable,
} from '../postgres/schema.ts';
import { readAgentsWithConnection } from '../server-mcp/project-grants.ts';
import { count, field, type Payload } from './event-projection/payload.ts';
import { matchesGithubEvents, repositoryInScope } from './trigger-matching.ts';

export const githubAccessCacheMaxAgeMs = 24 * 60 * 60 * 1000;

type Installation = typeof githubInstallationsTable.$inferSelect;

export type GithubIgnoredReason =
    | 'installation_suspended'
    | 'no_installation'
    | 'no_repository'
    | 'recovery_abandoned'
    | 'repository_inaccessible'
    | 'unknown_installation'
    | 'unsupported_event';

export type GithubRoute =
    | { ignored: GithubIgnoredReason; kind: 'ignored' }
    | { installation: Installation; kind: 'routed'; repositoryId: number };

export async function routeGithubDelivery(db: Pick<HausDatabase, 'select'>, payload: Payload) {
    const githubInstallationId = count(field(payload, 'installation'), 'id');
    if (githubInstallationId === null) {
        return { ignored: 'no_installation', kind: 'ignored' } satisfies GithubRoute;
    }
    const [installation] = await db
        .select()
        .from(githubInstallationsTable)
        .where(
            and(
                eq(githubInstallationsTable.installationId, githubInstallationId),
                ne(githubInstallationsTable.status, 'removed')
            )
        )
        .limit(1);
    if (!installation) {
        return { ignored: 'unknown_installation', kind: 'ignored' } satisfies GithubRoute;
    }
    if (installation.status !== 'active') {
        return { ignored: 'installation_suspended', kind: 'ignored' } satisfies GithubRoute;
    }
    const repositoryId = count(field(payload, 'repository'), 'id');
    if (repositoryId === null) {
        return { ignored: 'no_repository', kind: 'ignored' } satisfies GithubRoute;
    }
    if (!installation.accessibleRepositoryIds.includes(repositoryId)) {
        return { ignored: 'repository_inaccessible', kind: 'ignored' } satisfies GithubRoute;
    }
    return { installation, kind: 'routed', repositoryId } satisfies GithubRoute;
}

export interface GithubTriggerMatch {
    ownerAgentId: string;
    triggerId: string;
}

export async function matchGithubTriggers(
    db: Pick<HausDatabase, 'select'>,
    input: {
        event: GithubTriggerEventName;
        installation: Installation;
        now: Date;
        payload: Payload;
        repositoryId: number;
    }
) {
    const { installation } = input;
    const candidates = await db
        .select({
            config: githubTriggerConfigsTable,
            ownerAgentId: triggersTable.ownerAgentId,
            triggerId: triggersTable.id,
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
                isNull(githubTriggerConfigsTable.problem),
                eq(triggersTable.status, 'armed'),
                isNull(triggersTable.deletedAt)
            )
        );
    const matches = candidates
        .filter(({ config }) => {
            const events = githubTriggerEventsSchema.safeParse(config.events);
            return (
                events.success &&
                repositoryInScope({
                    accessibleRepositoryIds: installation.accessibleRepositoryIds,
                    repositoryId: input.repositoryId,
                    scope: config,
                }) &&
                matchesGithubEvents(events.data, input.event, input.payload)
            );
        })
        .map(({ ownerAgentId, triggerId }) => ({ ownerAgentId, triggerId }));
    const empty = { accessRevoked: [], fire: [], signInRequired: [] };
    if (matches.length === 0) {
        return empty;
    }
    if (!(await accessIsCurrent(db, installation, input.now))) {
        return { ...empty, signInRequired: matches } satisfies {
            accessRevoked: GithubTriggerMatch[];
            fire: GithubTriggerMatch[];
            signInRequired: GithubTriggerMatch[];
        };
    }
    const granted = await grantedAgents(db, installation, matches);
    return {
        accessRevoked: matches.filter((match) => !granted.has(match.ownerAgentId)),
        fire: matches.filter((match) => granted.has(match.ownerAgentId)),
        signInRequired: [],
    } satisfies {
        accessRevoked: GithubTriggerMatch[];
        fire: GithubTriggerMatch[];
        signInRequired: GithubTriggerMatch[];
    };
}

async function accessIsCurrent(
    db: Pick<HausDatabase, 'select'>,
    installation: Installation,
    now: Date
) {
    if (
        !(installation.connectionId && installation.accessSyncedAt) ||
        now.getTime() - installation.accessSyncedAt.getTime() > githubAccessCacheMaxAgeMs
    ) {
        return false;
    }
    const [connection] = await db
        .select({ connected: mcpConnectionsTable.connected })
        .from(mcpConnectionsTable)
        .where(
            and(
                eq(mcpConnectionsTable.serverId, installation.serverId),
                eq(mcpConnectionsTable.id, installation.connectionId)
            )
        )
        .limit(1);
    return connection?.connected === true;
}

async function grantedAgents(
    db: Pick<HausDatabase, 'select'>,
    installation: Installation,
    matches: readonly GithubTriggerMatch[]
) {
    if (!installation.connectionId) {
        return new Set();
    }
    return await readAgentsWithConnection(db, {
        agentIds: matches.map((match) => match.ownerAgentId),
        connectionId: installation.connectionId,
        serverId: installation.serverId,
    });
}
