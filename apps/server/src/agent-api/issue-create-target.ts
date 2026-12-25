import { and, asc, eq, isNull } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { IssueOrigin } from '../issues/issue-create.ts';
import {
    IssueAssigneeNotInProjectError,
    IssueAssigneeRequiredError,
} from '../issues/issue-errors.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import {
    agentHomeProject,
    requireAgentHomeProject,
    resolveIssueActorRef,
    resolveProjectKey,
} from './issue-refs.ts';
import { resolveAgentMessage } from './message-read.ts';
import { AgentTargetError, resolveAgentTarget } from './resolve-target.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function resolveIssueCreateProject(
    db: Reader,
    runner: ResolvedRunner,
    input: { assignee?: string | null; project?: string }
) {
    if (input.project === undefined) {
        return await requireAgentHomeProject(db, runner);
    }
    const projectId = await resolveProjectKey(db, runner.serverId, input.project);
    if (projectId === (await agentHomeProject(db, runner))) {
        return projectId;
    }
    const captains = await projectCaptains(db, runner.serverId, projectId);
    const handles = captains.map((captain) => `@${captain.handle}`);
    if (input.assignee === undefined || input.assignee === null) {
        throw new IssueAssigneeRequiredError(input.project, handles);
    }
    const assignee = await resolveIssueActorRef(db, runner, input.assignee);
    if (
        assignee.kind !== 'captain' ||
        !captains.some((captain) => captain.agentId === assignee.agentId)
    ) {
        throw new IssueAssigneeNotInProjectError(input.project, input.assignee, handles);
    }
    return projectId;
}

export async function resolveIssueOrigin(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: { from?: string; target?: string }
) {
    if (input.from === undefined || input.target === undefined) {
        return null;
    }
    const chatId = await resolveAgentTarget(db, runner, input.target);
    const message = await resolveAgentMessage(db, runner, input.from);
    if (message.chat_id !== chatId) {
        throw new AgentTargetError(`That message is not in ${input.target}.`);
    }
    return { chatId, messageId: message.id } satisfies IssueOrigin | null;
}

async function projectCaptains(db: Reader, serverId: string, projectId: string) {
    return await db
        .select({ agentId: agentsTable.id, handle: agentsTable.handle })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                eq(agentsTable.homeProjectId, projectId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .orderBy(asc(agentsTable.handle));
}
