import { and, eq, inArray } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable, tasksTable } from '../postgres/schema.ts';
import type { BacklogActor } from './seed-demo-backlog-issues.ts';
import { seedDemoTasks } from './seed-demo-tasks.ts';
import type { InboxSeedContext } from './seed-inbox-context.ts';

export type BacklogTaskActor = Exclude<BacklogActor, 'blippy' | 'owner' | 'tiny'>;

interface BacklogTask {
    actor: BacklogTaskActor;
    archived?: true;
    captain: 'blippy' | 'tiny';
    conversation?: readonly { author: 'crew' | 'owner'; content: string }[];
    model: string;
    origin: { chat: 'all' | 'product'; sequence: number };
    title: string;
}

const baseTaskTitles: readonly (readonly [BacklogTaskActor, string])[] = [
    ['audit', 'Audit the member directory for stale copy'],
    ['ship', 'Ship the avatar upload flow end to end'],
    ['sizeCap', 'Pick the upload size cap'],
    ['welcome', 'Write the onboarding welcome copy'],
];

const backlogTasks: readonly BacklogTask[] = [
    {
        actor: 'badge',
        captain: 'blippy',
        conversation: [
            { author: 'crew', content: 'Reproduced it from the Inbox. Tracing the read cursor.' },
            { author: 'owner', content: 'Thanks, this one bites me daily.' },
        ],
        model: 'gpt-5.6-sol',
        origin: { chat: 'product', sequence: 1 },
        title: 'Fix the sticky sidebar unread badge',
    },
    {
        actor: 'notes',
        captain: 'tiny',
        model: 'gpt-5.6-terra',
        origin: { chat: 'all', sequence: 4 },
        title: 'Draft the 31.15 release notes',
    },
    {
        actor: 'jank',
        archived: true,
        captain: 'blippy',
        conversation: [
            { author: 'crew', content: 'Scroll offset now survives refetches. Archiving.' },
        ],
        model: 'gpt-5.6-sol',
        origin: { chat: 'product', sequence: 2 },
        title: 'Keep the Issues board scroll position on refresh',
    },
    {
        actor: 'reminders',
        archived: true,
        captain: 'tiny',
        model: 'gpt-5.6-terra',
        origin: { chat: 'all', sequence: 4 },
        title: 'Move Reminders onto the new scheduler',
    },
];

export async function ensureBacklogTasks(db: HausDatabase, context: InboxSeedContext) {
    const { serverId } = context;
    const titled = [
        ...baseTaskTitles,
        ...backlogTasks.map((task) => [task.actor, task.title] as const),
    ];
    const titles = titled.map(([, title]) => title);
    const existing = await readTaskIds(db, serverId, titles);
    const missing = backlogTasks.filter((task) => !existing.has(task.title));
    if (missing.length > 0) {
        const origins = await readOrigins(db, context);
        const tasks = missing.flatMap((task) => {
            const origin = origins.get(originNonce(context, task.origin));
            return origin ? [demoTask(context, task, origin)] : [];
        });
        if (tasks.length < missing.length) {
            return null;
        }
        await seedDemoTasks(db, {
            computerId: context.computerId,
            projectId: context.productProjectId,
            serverId,
            tasks,
        });
    }
    const ids = await readTaskIds(db, serverId, titles);
    const tasks = new Map<BacklogTaskActor, string>();
    for (const [actor, title] of titled) {
        const id = ids.get(title);
        if (!id) {
            return null;
        }
        tasks.set(actor, id);
    }
    return tasks;
}

function demoTask(
    context: InboxSeedContext,
    task: BacklogTask,
    origin: { chatId: string; messageId: string }
) {
    const owner = { kind: 'user', userId: context.userId } as const;
    return {
        ...(task.archived ? { archived: true as const } : {}),
        conversation: (task.conversation ?? []).map((line) => ({
            author: line.author === 'crew' ? ('crew' as const) : owner,
            content: line.content,
        })),
        createdBy: {
            agentId: task.captain === 'blippy' ? context.blippyId : context.tinyId,
            kind: 'agent' as const,
        },
        model: task.model,
        origin,
        title: task.title,
    };
}

async function readTaskIds(db: HausDatabase, serverId: string, titles: string[]) {
    const rows = await db
        .select({ id: tasksTable.id, title: tasksTable.title })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), inArray(tasksTable.title, titles)));
    return new Map(rows.map((row) => [row.title, row.id]));
}

async function readOrigins(db: HausDatabase, context: InboxSeedContext) {
    const rows = await db
        .select({
            chatId: chatMessagesTable.chatId,
            id: chatMessagesTable.id,
            nonce: chatMessagesTable.nonce,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, context.serverId),
                inArray(
                    chatMessagesTable.nonce,
                    backlogTasks.map((task) => originNonce(context, task.origin))
                )
            )
        );
    return new Map(rows.map((row) => [row.nonce, { chatId: row.chatId, messageId: row.id }]));
}

function originNonce(context: InboxSeedContext, origin: BacklogTask['origin']) {
    const chatId = origin.chat === 'all' ? context.allChatId : context.productChatId;
    return `dev-${chatId}-${origin.sequence}`;
}
