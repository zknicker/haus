import { and, eq, inArray } from 'drizzle-orm';
import { ensureDeliveryState, setStopped } from '../agent-delivery/store.ts';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentDeliveryTable,
    chatMessagesTable,
    pullRequestReadingsTable,
    taskFollowsTable,
    taskPullRequestsTable,
    tasksTable,
} from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { type SeededDemoTask, seedDemoTasks } from './seed-demo-tasks.ts';
import { findInboxSeedContext, type InboxSeedContext } from './seed-inbox-context.ts';
import { ensureShowcaseCheckouts } from './seed-task-showcase-checkouts.ts';
import { seedShowcaseContext } from './seed-task-showcase-context.ts';
import {
    attachShowcaseImage,
    ensureShowcaseImageBytes,
    ensureShowcaseWorkspaceFiles,
} from './seed-task-showcase-files.ts';
import { armShowcaseLiveRun } from './seed-task-showcase-live.ts';
import { type ShowcaseAgent, writeShowcaseTimeline } from './seed-task-showcase-runs.ts';
import {
    artifactTask,
    failedTask,
    stoppedTask,
    unopenedRepoTask,
} from './seed-task-showcase-specs-more.ts';
import {
    finishedTask,
    liveTask,
    pullUrl,
    type ShowcaseTask,
    showcaseRepository,
    thinkingTask,
} from './seed-task-showcase-specs.ts';

const showcaseTasks = [
    liveTask,
    finishedTask,
    thinkingTask,
    failedTask,
    stoppedTask,
    unopenedRepoTask,
    artifactTask,
];

const runtimeId = 'codex';

export async function seedDevelopmentTaskShowcase(
    db: HausDatabase,
    input: {
        attachmentRoot?: AttachmentRoot;
        computerDataRoot?: string;
        serverId: string;
        userId: string;
    }
) {
    const now = Date.now();
    const tasks = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const context = await findInboxSeedContext(tx, input);
        if (!context) {
            return null;
        }
        const existing = await readShowcaseTasks(tx, input.serverId);
        const missing = showcaseTasks.filter((task) => !existing.has(task.title));
        if (missing.length > 0) {
            await createShowcaseTasks(tx, context, missing, now);
        }
        const seeded = await readShowcaseTasks(tx, input.serverId);
        const live = seeded.get(liveTask.title);
        if (live?.agentId && live.chatId) {
            await armShowcaseLiveRun(tx, showcaseAgent(context, liveTask, live), now);
        }
        for (const spec of showcaseTasks) {
            const task = seeded.get(spec.title);
            if (spec.conversationTokens && task) {
                await seedShowcaseContext(
                    tx,
                    showcaseAgent(context, spec, task),
                    spec.conversationTokens,
                    now
                );
            }
        }
        return seeded;
    });
    const artifacts = tasks?.get(artifactTask.title);
    if (input.computerDataRoot && artifacts?.agentId) {
        await ensureShowcaseWorkspaceFiles({
            agentId: artifacts.agentId,
            computerDataRoot: input.computerDataRoot,
            serverId: input.serverId,
        });
    }
    const finished = tasks?.get(finishedTask.title);
    if (input.computerDataRoot && finished?.agentId) {
        await ensureShowcaseCheckouts({
            agentId: finished.agentId,
            checkouts: finishedTask.checkouts ?? [],
            computerDataRoot: input.computerDataRoot,
            serverId: input.serverId,
        });
    }
    if (input.attachmentRoot && tasks) {
        await ensureShowcaseImageBytes(db, input.attachmentRoot, input.serverId);
    }
}

async function createShowcaseTasks(
    tx: HausDatabase,
    context: InboxSeedContext,
    specs: readonly ShowcaseTask[],
    now: number
) {
    const origin = await readOrigin(tx, context);
    if (!origin) {
        return;
    }
    const seeded = await seedDemoTasks(tx, {
        computerId: context.computerId,
        projectId: context.productProjectId,
        serverId: context.serverId,
        tasks: specs.map((spec) => {
            const captainId = spec.captain === 'blippy' ? context.blippyId : context.tinyId;
            return {
                captainId,
                createdBy: spec.startedByPerson
                    ? { kind: 'user' as const, userId: context.userId }
                    : { agentId: captainId, kind: 'agent' as const },
                model: spec.model,
                origin,
                repo: spec.repo ? { name: spec.repo, ref: 'main' } : undefined,
                title: spec.title,
            };
        }),
    });
    for (const [index, spec] of specs.entries()) {
        const task = seeded[index];
        if (!task?.agentId) {
            throw new Error(`The Task showcase wrote no Agent for ${spec.title}.`);
        }
        await writeShowcaseTask(tx, context, spec, { ...task, agentId: task.agentId }, now);
    }
}

async function writeShowcaseTask(
    tx: HausDatabase,
    context: InboxSeedContext,
    spec: ShowcaseTask,
    task: SeededDemoTask & { agentId: string },
    now: number
) {
    const agent = showcaseAgent(context, spec, task);
    await tx
        .insert(taskFollowsTable)
        .values({ serverId: context.serverId, taskChatId: task.chatId, userId: context.userId })
        .onConflictDoNothing();
    const { attachmentMessageId } = await writeShowcaseTimeline(tx, agent, spec.entries, now);
    if (attachmentMessageId) {
        await attachShowcaseImage(tx, { ...agent, messageId: attachmentMessageId });
    }
    if (spec.pullRequest) {
        const reading = spec.pullRequest;
        const settled = reading.state === 'merged' || reading.state === 'closed';
        await tx
            .insert(pullRequestReadingsTable)
            .values({
                ...reading,
                observedAt: new Date(now),
                repository: showcaseRepository,
                serverId: context.serverId,
                settledAt: settled ? new Date(now - 30 * 60_000) : null,
                source: 'github',
                url: pullUrl(reading.number),
            })
            .onConflictDoNothing();
        await tx.insert(taskPullRequestsTable).values({
            number: reading.number,
            repository: showcaseRepository,
            serverId: context.serverId,
            taskId: task.id,
        });
    }
    await ensureDeliveryState(tx, agent);
    if (spec.delivery === 'stopped') {
        await setStopped(tx, { ...agent, stopped: true });
    }
    if (spec.delivery === 'no-repo') {
        await tx
            .update(agentDeliveryTable)
            .set({
                consecutiveFailures: 1,
                lastFailureAt: new Date(now - 30 * 60_000),
                lastFailureCode: 'checkout-failed',
                lastFailureKind: 'checkout',
                pausedAt: new Date(now - 30 * 60_000),
                pauseStep: 0,
                retryAfter: new Date(now + 30 * 60_000),
                sameFailureStreak: 1,
                updatedAt: new Date(now),
            })
            .where(eq(agentDeliveryTable.agentId, task.agentId));
    }
    if (spec.delivery === 'failed') {
        await tx
            .update(agentDeliveryTable)
            .set({
                consecutiveFailures: 1,
                lastFailureAt: new Date(now - 38 * 60_000),
                lastFailureKind: 'transport',
                sameFailureStreak: 1,
                updatedAt: new Date(now),
            })
            .where(eq(agentDeliveryTable.agentId, task.agentId));
    }
}

function showcaseAgent(
    context: InboxSeedContext,
    spec: ShowcaseTask,
    task: { agentId: string | null; chatId: string | null }
) {
    if (!(task.agentId && task.chatId)) {
        throw new Error(`The Task showcase found no Agent or Chat for ${spec.title}.`);
    }
    const agent: ShowcaseAgent = {
        agentId: task.agentId,
        chatId: task.chatId,
        computerId: context.computerId,
        modelId: spec.model,
        runtimeId,
        serverId: context.serverId,
        userId: context.userId,
    };
    return agent;
}

async function readShowcaseTasks(tx: HausDatabase, serverId: string) {
    const rows = await tx
        .select({
            agentId: tasksTable.agentId,
            chatId: tasksTable.chatId,
            id: tasksTable.id,
            title: tasksTable.title,
        })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, serverId),
                inArray(
                    tasksTable.title,
                    showcaseTasks.map((task) => task.title)
                )
            )
        );
    return new Map(rows.map((row) => [row.title, row]));
}

async function readOrigin(tx: HausDatabase, context: InboxSeedContext) {
    const [message] = await tx
        .select({ chatId: chatMessagesTable.chatId, messageId: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, context.serverId),
                eq(chatMessagesTable.nonce, `dev-${context.productChatId}-2`)
            )
        )
        .limit(1);
    return message ?? null;
}
