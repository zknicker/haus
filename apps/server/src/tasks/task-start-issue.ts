import { type Issue, sameIssueActor } from '@haus/api';
import { retireIssueAssignments } from '../issues/issue-inbox.ts';
import { findIssueByCode } from '../issues/issue-read.ts';
import { updateIssue } from '../issues/issue-update.ts';
import type { IssueTx } from '../issues/issue-write.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { TaskInvariantError } from './task-errors.ts';
import { notHomeProjectError } from './task-project.ts';

export async function readStartIssue(
    db: HausDatabase,
    input: { hasBrief: boolean; code: string; homeProjectId: string; serverId: string }
) {
    const issue = await findIssueByCode(db, input.serverId, input.code);
    if (issue.projectId !== input.homeProjectId) {
        throw await notHomeProjectError(db, {
            projectId: issue.projectId,
            serverId: input.serverId,
        });
    }
    if (issue.state.type !== 'open') {
        throw new TaskInvariantError(
            `${issue.code} is ${issue.state.id.replaceAll('_', ' ')}, so no Task started for it.`
        );
    }
    if (issue.state.id === 'backlog' && !input.hasBrief) {
        throw new TaskInvariantError(
            'A backlog Issue stays parked. Include a note to start work on it.'
        );
    }
    return issue;
}

export async function assignStartIssue(
    db: IssueTx,
    issue: Issue,
    input: { captainId: string; taskId: string; hasBrief: boolean }
) {
    const captain = { agentId: input.captainId, kind: 'captain' } as const;
    const written = await updateIssue(db, captain, {
        expectAssignee: sameIssueActor(issue.assignee, captain) ? captain : null,
        expectedVersion: issue.version,
        issueId: issue.id,
        startedTaskId: input.taskId,
        patch: { state: 'in_progress', assignee: { kind: 'task', taskId: input.taskId } },
        serverId: issue.serverId,
    });
    if (input.hasBrief) {
        await retireIssueAssignments(db, { issueId: issue.id, serverId: issue.serverId });
        return { events: written.events, wakes: [] };
    }
    if (!written.agentWakes.length) {
        throw new TaskInvariantError('The Issue could not reach the crew, so no Task started.');
    }
    return { events: written.events, wakes: written.agentWakes };
}
