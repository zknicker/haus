import type { IssueActor, IssueCreateInput } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { ensureDeliveryState } from '../agent-delivery/store.ts';
import { createCaptainChat } from '../chats/captain-chat.ts';
import { forgePilotAgentId, forgePilotHandle } from '../issues/forge-pilot-config.ts';
import { createIssue } from '../issues/issue-create.ts';
import { updateIssue } from '../issues/issue-update.ts';
import { clearIssueWait, setIssueWait } from '../issues/issue-waits.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import {
    agentsTable,
    chatsTable,
    issuesTable,
    projectsTable,
    taskKeysTable,
} from '../postgres/schema.ts';
import { insertProject } from '../projects/insert-project.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { findDevelopmentComputer } from './seed-computer-attachment.ts';
import { demoAgent } from './seed-demo-agent.ts';
import { ensureForgeWaitDecision } from './seed-forge-pilot-wait.ts';

const techProjectName = 'tech';
export async function seedDevelopmentForgePilot(
    db: HausDatabase,
    input: { serverId: string; userId: string }
) {
    if (process.env.HAUS_FORGE_PILOT !== '1') {
        return;
    }
    await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const computer = await findDevelopmentComputer(tx, input.serverId);
        if (!computer) {
            return;
        }
        const tech = await ensureTechProject(tx, input);
        await ensureForgeAgent(tx, { ...input, computerId: computer.id, projectId: tech.chatId });
        const forge: IssueActor = { agentId: forgePilotAgentId, kind: 'captain' };
        const owner: IssueActor = { kind: 'user', userId: input.userId };
        const ready = await ensureFixtureIssue(tx, {
            assignee: forge,
            description:
                'Trace the first MerchBase disconnect and confirm why the hosted sign-in keeps expiring.',
            number: 30,
            owner,
            priority: 'high',
            projectId: tech.chatId,
            serverId: input.serverId,
            state: 'todo',
            title: 'Investigate recurring MerchBase disconnects',
        });
        const dependency = await ensureFixtureIssue(tx, {
            assignee: null,
            description:
                'Rotate the hosted connector token before the dependent investigation resumes.',
            number: 52,
            owner,
            priority: 'normal',
            projectId: tech.chatId,
            serverId: input.serverId,
            state: 'in_progress',
            title: 'Refresh the MerchBase connector token',
        });
        const waiting = await ensureFixtureIssue(tx, {
            assignee: forge,
            description: `Waiting on TECH-52 before resetting the hosted connector.`,
            number: 60,
            owner,
            priority: 'normal',
            projectId: tech.chatId,
            serverId: input.serverId,
            state: 'todo',
            title: 'Reset the MerchBase connector after approval',
        });
        const dated = await ensureFixtureIssue(tx, {
            assignee: forge,
            description: 'Recheck the next disconnect after the connector token refresh window.',
            number: 59,
            owner,
            priority: 'low',
            projectId: tech.chatId,
            serverId: input.serverId,
            state: 'todo',
            title: 'Recheck the next MerchBase disconnect',
        });
        await clearIssueWait(tx, { issueId: ready.id, serverId: input.serverId });
        await clearIssueWait(tx, { issueId: dependency.id, serverId: input.serverId });
        const decision = await ensureForgeWaitDecision(tx, input);
        if (decision) {
            await setIssueWait(tx, {
                dependencyIssueId: dependency.id,
                decisionId: decision,
                issueId: waiting.id,
                nextCheckAt: daysFromNow(1),
                owner: forge,
                reason: 'approval to reset the connector',
                serverId: input.serverId,
            });
        } else {
            await clearIssueWait(tx, { issueId: waiting.id, serverId: input.serverId });
        }
        await setIssueWait(tx, {
            issueId: dated.id,
            nextCheckAt: daysFromNow(2),
            owner: forge,
            reason: 'the next hosted connector refresh window',
            serverId: input.serverId,
        });
    });
}

async function ensureForgeAgent(
    tx: HausDatabase,
    input: { computerId: string; projectId: string; serverId: string; userId: string }
) {
    const [existing] = await tx
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, forgePilotAgentId)))
        .limit(1);
    const [avatar] = await tx
        .select({ avatarColor: agentsTable.avatarColor, avatarId: agentsTable.avatarId })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.handle, 'tiny')))
        .limit(1);
    if (!existing) {
        const now = new Date();
        if (!avatar?.avatarId) {
            throw new Error('The development Server has no seeded Agent avatar.');
        }
        await tx.insert(agentsTable).values(
            demoAgent({
                avatar: { color: avatar.avatarColor ?? null, id: avatar.avatarId },
                computerId: input.computerId,
                createdByUserId: input.userId,
                description: 'Traces the first useful signal and keeps blocked work visible.',
                displayName: 'Forge',
                handle: forgePilotHandle,
                homeProjectId: input.projectId,
                id: forgePilotAgentId,
                modelId: 'gpt-5.6-sol',
                reportedAt: now,
                serverId: input.serverId,
            })
        );
    } else if (avatar?.avatarId) {
        await tx
            .update(agentsTable)
            .set({ avatarColor: avatar.avatarColor, avatarId: avatar.avatarId })
            .where(
                and(eq(agentsTable.serverId, input.serverId), eq(agentsTable.id, forgePilotAgentId))
            );
    }
    const [captainChat] = await tx
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.kind, 'captain'),
                eq(chatsTable.captainAgentId, forgePilotAgentId)
            )
        )
        .limit(1);
    if (!captainChat) {
        await createCaptainChat(tx, {
            agentId: forgePilotAgentId,
            ownerUserId: input.userId,
            serverId: input.serverId,
        });
    }
    await ensureDeliveryState(tx, { agentId: forgePilotAgentId, serverId: input.serverId });
}

async function ensureTechProject(tx: HausDatabase, input: { serverId: string; userId: string }) {
    const [existing] = await tx
        .select({ chatId: projectsTable.chatId, taskKeyId: projectsTable.taskKeyId })
        .from(projectsTable)
        .innerJoin(chatsTable, eq(chatsTable.id, projectsTable.chatId))
        .innerJoin(taskKeysTable, eq(taskKeysTable.id, projectsTable.taskKeyId))
        .where(
            and(
                eq(projectsTable.serverId, input.serverId),
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.name, techProjectName)
            )
        )
        .limit(1);
    if (existing) {
        return existing;
    }
    const chatId = createOpaqueId('cht');
    const { taskKeyId } = await insertProject(tx, {
        chat: { id: chatId, name: techProjectName },
        key: 'TECH',
        serverId: input.serverId,
        userIds: [input.userId],
    });
    return { chatId, taskKeyId };
}

async function ensureFixtureIssue(
    tx: HausDatabase,
    input: IssueCreateInput & { assignee: IssueActor | null; number: number; owner: IssueActor }
) {
    const [existing] = await tx
        .select()
        .from(issuesTable)
        .where(
            and(
                eq(issuesTable.serverId, input.serverId),
                eq(issuesTable.projectId, input.projectId),
                eq(issuesTable.number, input.number)
            )
        )
        .limit(1);
    if (existing) {
        return existing;
    }
    const [key] = await tx
        .select({ id: taskKeysTable.id })
        .from(taskKeysTable)
        .innerJoin(projectsTable, eq(projectsTable.taskKeyId, taskKeysTable.id))
        .where(
            and(
                eq(taskKeysTable.serverId, input.serverId),
                eq(projectsTable.serverId, input.serverId),
                eq(projectsTable.chatId, input.projectId)
            )
        )
        .limit(1);
    if (!key) {
        throw new Error(`The TECH project has no key ledger for ${input.title}.`);
    }
    await tx
        .update(taskKeysTable)
        .set({ nextNumber: input.number })
        .where(and(eq(taskKeysTable.serverId, input.serverId), eq(taskKeysTable.id, key.id)));
    const created = await createIssue(tx, input.owner, {
        description: input.description,
        priority: input.priority,
        projectId: input.projectId,
        serverId: input.serverId,
        state: input.state,
        title: input.title,
    });
    if (created.issue.number !== input.number) {
        throw new Error(`Expected TECH-${input.number}, got ${created.issue.code}.`);
    }
    if (input.assignee) {
        await updateIssue(tx, input.owner, {
            expectedVersion: created.issue.version,
            issueId: created.issue.id,
            patch: { assignee: input.assignee },
            serverId: input.serverId,
        });
    }
    return await readIssueRow(tx, input.serverId, created.issue.id);
}

async function readIssueRow(tx: HausDatabase, serverId: string, issueId: string) {
    const [issue] = await tx
        .select()
        .from(issuesTable)
        .where(and(eq(issuesTable.serverId, serverId), eq(issuesTable.id, issueId)))
        .limit(1);
    if (!issue) {
        throw new Error(`The seeded Issue ${issueId} disappeared.`);
    }
    return issue;
}

function daysFromNow(days: number) {
    return new Date(Date.now() + days * 86_400_000);
}
