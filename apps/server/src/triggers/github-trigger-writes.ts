import type { GithubTrigger, GithubTriggerConfigInput, Trigger } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { githubTriggerConfigsTable, triggersTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import {
    type GithubAuthoringDependencies,
    lookupGithubRepositories,
    validateGithubTriggerConfig,
} from './github-trigger-config.ts';
import { type TriggerClock, TriggerRequestRefusedError } from './trigger-model.ts';
import { readTrigger } from './trigger-queries.ts';
import type { TriggerAnchor, TriggerAuthorization } from './trigger-writes.ts';

export interface CreateGithubTriggerRowInput {
    createdByUserId: string | null;
    github: GithubTriggerConfigInput;
    instruction: string | null;
    origin: string;
    ownerAgentId: string;
    serverId: string;
    title: string;
}

export async function createGithubTriggerRow(
    dependencies: GithubAuthoringDependencies,
    input: CreateGithubTriggerRowInput,
    resolveAnchor: (tx: HausDatabase, triggerId: string) => Promise<TriggerAnchor>,
    clock: TriggerClock
): Promise<{ event: PreparedRealtimeEvent | null; trigger: GithubTrigger }> {
    const repositories = await lookupGithubRepositories(dependencies, {
        config: input.github,
        serverId: input.serverId,
    });
    const now = clock.now();
    const triggerId = createOpaqueId('trg');
    return await dependencies.db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const anchor = await resolveAnchor(tx, triggerId);
        const config = await validateGithubTriggerConfig(tx, {
            config: input.github,
            editingTriggerId: null,
            now,
            ownerAgentId: input.ownerAgentId,
            repositories,
            serverId: input.serverId,
        });
        await tx.insert(triggersTable).values({
            anchorChatId: anchor.chatId,
            anchorMessageId: anchor.messageId,
            createdAt: now,
            createdByUserId: input.createdByUserId,
            id: triggerId,
            instruction: input.instruction,
            kind: 'github',
            ownerAgentId: input.ownerAgentId,
            secretHash: null,
            serverId: input.serverId,
            status: 'armed',
            title: input.title.trim(),
            updatedAt: now,
        });
        await tx
            .insert(githubTriggerConfigsTable)
            .values({ ...config, serverId: input.serverId, triggerId });
        return {
            event: anchor.event ?? null,
            trigger: requireGithubTrigger(
                await readTrigger(tx, { origin: input.origin, serverId: input.serverId, triggerId })
            ),
        };
    });
}

export async function updateGithubTriggerRow(
    dependencies: GithubAuthoringDependencies,
    input: {
        github: GithubTriggerConfigInput;
        instruction?: string | null;
        origin: string;
        serverId: string;
        title?: string;
        triggerId: string;
    },
    authorize: TriggerAuthorization,
    clock: TriggerClock
): Promise<Trigger> {
    const repositories = await lookupGithubRepositories(dependencies, {
        config: input.github,
        serverId: input.serverId,
    });
    const now = clock.now();
    return await dependencies.db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await authorize(tx);
        const current = requireGithubTrigger(await readTrigger(tx, input));
        const config = await validateGithubTriggerConfig(tx, {
            config: input.github,
            editingTriggerId: current.id,
            now,
            ownerAgentId: current.ownerAgentId,
            repositories,
            serverId: input.serverId,
        });
        await tx
            .update(githubTriggerConfigsTable)
            .set(config)
            .where(
                and(
                    eq(githubTriggerConfigsTable.serverId, input.serverId),
                    eq(githubTriggerConfigsTable.triggerId, current.id)
                )
            );
        await tx
            .update(triggersTable)
            .set({
                ...(input.title === undefined ? {} : { title: input.title.trim() }),
                ...(input.instruction === undefined
                    ? {}
                    : { instruction: input.instruction?.trim() || null }),
                updatedAt: now,
                version: current.version + 1,
            })
            .where(
                and(eq(triggersTable.serverId, input.serverId), eq(triggersTable.id, current.id))
            );
        return await readTrigger(tx, input);
    });
}

export function requireGithubTrigger(trigger: Trigger): GithubTrigger {
    if (trigger.kind !== 'github') {
        throw new TriggerRequestRefusedError(
            'trigger_kind_mismatch',
            'A webhook Trigger has no GitHub configuration to change.'
        );
    }
    return trigger;
}
