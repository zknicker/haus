import { type IssueActor, type IssueCreateInput, issueStateType } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { addIssueComment } from '../issues/issue-comments.ts';
import { createIssue } from '../issues/issue-create.ts';
import type { IssueAgentWake } from '../issues/issue-inbox.ts';
import { updateIssue } from '../issues/issue-update.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { issuesTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { createTaskLabel, listTaskLabels, updateTaskLabel } from '../task-labels/task-labels.ts';
import {
    type BacklogActor,
    type BacklogIssue,
    type BacklogLabel,
    backlogIssues,
    backlogLabels,
} from './seed-demo-backlog-issues.ts';
import { type BacklogTaskActor, ensureBacklogTasks } from './seed-demo-backlog-tasks.ts';
import { findInboxSeedContext } from './seed-inbox-context.ts';

interface BacklogSeed {
    actors: Record<BacklogActor, IssueActor>;
    labels: Map<BacklogLabel, string>;
    projectId: string;
    serverId: string;
}

export async function seedDevelopmentBacklog(
    db: HausDatabase,
    input: { serverId: string; userId: string }
) {
    await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const context = await findInboxSeedContext(tx, input);
        if (!context) {
            return;
        }
        const tasks = await ensureBacklogTasks(tx, context);
        if (!tasks) {
            return;
        }
        const seed: BacklogSeed = {
            actors: backlogActors(context, tasks),
            labels: await ensureLabels(tx, input),
            projectId: context.productProjectId,
            serverId: input.serverId,
        };
        const issues = await readIssueIds(tx, seed);
        for (const spec of backlogIssues) {
            if (!issues.has(spec.title)) {
                issues.set(spec.title, await writeIssue(tx, seed, spec, issues));
            }
        }
    });
}

async function writeIssue(
    db: HausDatabase,
    seed: BacklogSeed,
    spec: BacklogIssue,
    issues: ReadonlyMap<string, string>
) {
    const { serverId } = seed;
    const [initial, ...moves] = spec.states;
    const creator = seed.actors[spec.creator];
    const assignee = spec.assignee ? seed.actors[spec.assignee] : null;
    const assignOnCreate =
        assignee?.kind === 'user' || (moves.length === 0 && issueStateType(initial) === 'closed');
    const parentId = spec.parent ? issues.get(spec.parent) : undefined;
    if (spec.parent && !parentId) {
        throw new Error(`The backlog seed lists ${spec.title} before its parent.`);
    }
    const created = await createIssue(db, creator, {
        ...(assignOnCreate && assignee ? { assignee } : {}),
        ...(spec.dueInDays === undefined ? {} : { dueOn: dueOn(spec.dueInDays) }),
        ...(parentId ? { parentId } : {}),
        description: spec.description,
        labelIds: spec.labels.map((label) => labelId(seed, label)),
        priority: spec.priority,
        projectId: seed.projectId,
        serverId,
        state: initial,
        title: spec.title,
    } satisfies IssueCreateInput);
    requireQuiet(spec, created.agentWakes);
    const issueId = created.issue.id;
    let version = created.issue.version;
    const comment = async (author: IssueActor, body: string) => {
        const result = await addIssueComment(db, author, { body, issueId, serverId });
        requireQuiet(spec, result.agentWakes);
    };
    const patch = async (patchInput: Parameters<typeof updateIssue>[2]['patch']) => {
        const result = await updateIssue(db, assignee ?? creator, {
            expectedVersion: version,
            issueId,
            patch: patchInput,
            serverId,
        });
        requireQuiet(spec, result.agentWakes);
        version = result.issue.version;
    };
    for (const line of spec.discussion ?? []) {
        await comment(seed.actors[line.author], line.body);
    }
    if (assignee && !assignOnCreate) {
        await patch({ assignee });
    }
    for (const state of moves) {
        await patch({ state });
    }
    for (const body of spec.updates ?? []) {
        await comment(assignee ?? creator, body);
    }
    return issueId;
}

function backlogActors(
    context: { blippyId: string; tinyId: string; userId: string },
    tasks: ReadonlyMap<BacklogTaskActor, string>
) {
    const task = (actor: BacklogTaskActor) => {
        const taskId = tasks.get(actor);
        if (!taskId) {
            throw new Error(`The backlog seed resolved no ${actor} Task.`);
        }
        return { kind: 'task', taskId } satisfies IssueActor;
    };
    return {
        audit: task('audit'),
        badge: task('badge'),
        blippy: { agentId: context.blippyId, kind: 'captain' },
        jank: task('jank'),
        notes: task('notes'),
        owner: { kind: 'user', userId: context.userId },
        reminders: task('reminders'),
        ship: task('ship'),
        sizeCap: task('sizeCap'),
        tiny: { agentId: context.tinyId, kind: 'captain' },
        welcome: task('welcome'),
    } satisfies Record<BacklogActor, IssueActor>;
}

async function ensureLabels(db: HausDatabase, input: { serverId: string; userId: string }) {
    const member = { id: input.userId };
    const existing = new Map(
        (await listTaskLabels(db, member, input.serverId)).map((label) => [label.name, label.id])
    );
    const labels = new Map<BacklogLabel, string>();
    for (const name of Object.keys(backlogLabels) as BacklogLabel[]) {
        const color = backlogLabels[name];
        const found = existing.get(name);
        if (found) {
            labels.set(name, found);
            continue;
        }
        const { label } = await createTaskLabel(db, member, { name, serverId: input.serverId });
        await updateTaskLabel(db, member, { color, labelId: label.id, serverId: input.serverId });
        labels.set(name, label.id);
    }
    return labels;
}

async function readIssueIds(db: HausDatabase, seed: BacklogSeed) {
    const rows = await db
        .select({ id: issuesTable.id, title: issuesTable.title })
        .from(issuesTable)
        .where(
            and(eq(issuesTable.serverId, seed.serverId), eq(issuesTable.projectId, seed.projectId))
        );
    return new Map(rows.map((row) => [row.title, row.id]));
}

function labelId(seed: BacklogSeed, label: BacklogLabel) {
    const id = seed.labels.get(label);
    if (!id) {
        throw new Error(`The backlog seed created no ${label} label.`);
    }
    return id;
}

function requireQuiet(spec: BacklogIssue, wakes: readonly IssueAgentWake[]) {
    if (wakes.length > 0) {
        throw new Error(`The backlog seed woke an Agent while writing ${spec.title}.`);
    }
}

function dueOn(days: number) {
    return new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
}
