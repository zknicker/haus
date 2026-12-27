import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray, isNull, notInArray } from 'drizzle-orm';
import { z } from 'zod';
import type { HausDatabase } from '../../postgres/connection.ts';
import { agentsTable, chatsTable, projectsTable } from '../../postgres/schema.ts';
import { removeProjects } from '../../projects/project-deletion.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { removeAnchoredWork } from '../../reminders/remove-anchored-work.ts';
import { requireServerMembership } from '../../servers/server-access.ts';
import { lockServerRow } from '../../servers/server-lock.ts';
import { memberProcedure } from '../server/procedure.ts';

const localhostHostPattern = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/u;
const cleanupIdsSchema = z.array(z.string().min(1)).max(20);
const cleanupEvalChatsInputSchema = z
    .object({
        chatIds: cleanupIdsSchema,
        projectIds: cleanupIdsSchema,
        serverId: z.string().min(1),
    })
    .refine(({ chatIds, projectIds }) => chatIds.length + projectIds.length > 0, {
        message: 'Name a channel or a Project to clean up.',
    });

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

interface CleanupEvalChatsDependencies {
    nodeEnvironment?: string;
}

function getDependencies() {
    return { nodeEnvironment: process.env.NODE_ENV } satisfies CleanupEvalChatsDependencies;
}

export function createCleanupEvalChatsProcedure(
    getProcedureDependencies: () => CleanupEvalChatsDependencies = getDependencies
) {
    return memberProcedure.input(cleanupEvalChatsInputSchema).mutation(async ({ ctx, input }) => {
        assertEvalCleanupAllowed(ctx.requestHost, getProcedureDependencies());
        await requireServerMembership(ctx.hausDb, ctx.member, input.serverId);

        const { channels, events, projects } = await ctx.hausDb.transaction(async (tx) => {
            await lockServerRow(tx, input.serverId);
            const removedChannels = await removeChannels(tx, input);
            const removedProjects = await removeEvalProjects(tx, input);
            return {
                channels: removedChannels.ids,
                events: [...removedChannels.events, ...removedProjects.events],
                projects: removedProjects.ids,
            };
        });
        publishRealtime(events);

        return { deletedChatIds: channels.sort(), deletedProjectIds: projects.sort() };
    });
}

export const cleanupEvalChatsRoute = createCleanupEvalChatsProcedure();

export function assertEvalCleanupAllowed(
    requestHost: string | null,
    dependencies: CleanupEvalChatsDependencies
) {
    if (dependencies.nodeEnvironment === 'production') {
        throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Agent eval cleanup is unavailable in production.',
        });
    }

    if (!(requestHost && localhostHostPattern.test(requestHost.toLowerCase()))) {
        throw new TRPCError({
            code: 'FORBIDDEN',
            message: 'Agent eval cleanup is available only from localhost.',
        });
    }
}

async function removeChannels(tx: Tx, input: { chatIds: string[]; serverId: string }) {
    const channels = await tx
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.kind, 'channel'),
                inArray(chatsTable.id, input.chatIds)
            )
        );
    const ids = channels.map(({ id }) => id);
    const events = await removeAnchoredWork(tx, { chatIds: ids, serverId: input.serverId });
    await tx
        .delete(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), inArray(chatsTable.id, ids)));
    return { events, ids };
}

async function removeEvalProjects(tx: Tx, input: { projectIds: string[]; serverId: string }) {
    const projects = await tx
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(
            and(
                eq(projectsTable.serverId, input.serverId),
                inArray(projectsTable.id, input.projectIds)
            )
        );
    const ids = projects.map(({ id }) => id);
    const homed = and(
        eq(agentsTable.serverId, input.serverId),
        inArray(agentsTable.homeProjectId, ids)
    );
    const [resident] = await tx
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(homed)
        .limit(1);
    if (resident) {
        await tx
            .update(agentsTable)
            .set({ homeProjectId: await requireOtherProjectId(tx, input.serverId, ids) })
            .where(homed);
    }
    const events = await removeProjects(tx, { projectIds: ids, serverId: input.serverId });
    return { events, ids };
}

async function requireOtherProjectId(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    removedProjectIds: string[]
) {
    const [project] = await db
        .select({ id: projectsTable.id })
        .from(projectsTable)
        .where(
            and(
                eq(projectsTable.serverId, serverId),
                notInArray(projectsTable.id, removedProjectIds),
                isNull(projectsTable.archivedAt),
                isNull(projectsTable.deletedAt)
            )
        )
        .orderBy(asc(projectsTable.createdAt), asc(projectsTable.id))
        .limit(1);
    if (!project) {
        throw new TRPCError({
            code: 'CONFLICT',
            message:
                'An Agent lives in a cleaned Project and the Server has no other open Project.',
        });
    }
    return project.id;
}
