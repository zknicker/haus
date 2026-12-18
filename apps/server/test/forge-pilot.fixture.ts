import { ensureDeliveryState } from '../src/agent-delivery/store.ts';
import { forgePilotAgentId } from '../src/issues/forge-pilot-config.ts';
import { createIssue } from '../src/issues/issue-create.ts';
import { retireIssueAssignments } from '../src/issues/issue-inbox.ts';
import { updateIssue } from '../src/issues/issue-update.ts';
import type { HausConnection } from '../src/postgres/connection.ts';
import { agentsTable } from '../src/postgres/schema.ts';
import { seedTaskBoard, type TaskBoard } from './issue-delivery.fixture.ts';
export async function createForgeBoard(connection: HausConnection) {
    const board = await seedTaskBoard(connection.db);
    await connection.db.insert(agentsTable).values({
        computerId: board.seed.computerId,
        desiredModelId: 'fake-model',
        desiredRuntimeId: 'codex',
        displayName: 'Forge',
        handle: `forge-${board.seed.serverId
            .slice(-8)
            .toLowerCase()
            .replaceAll(/[^a-z0-9]/gu, 'a')}`,
        homeProjectId: board.seed.channelId,
        homeTimezone: 'UTC',
        id: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    await ensureDeliveryState(connection.db, {
        agentId: forgePilotAgentId,
        serverId: board.seed.serverId,
    });
    return board;
}

export async function forgeIssue(
    connection: HausConnection,
    board: TaskBoard,
    title: string,
    priority: 'urgent' | 'high' | 'normal' | 'low',
    state: 'backlog' | 'todo' = 'todo'
) {
    const created = await createIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            priority,
            projectId: board.seed.channelId,
            serverId: board.seed.serverId,
            state,
            title,
        }
    );
    const updated = await updateIssue(
        connection.db,
        { kind: 'user', userId: board.seed.userId },
        {
            expectedVersion: created.issue.version,
            issueId: created.issue.id,
            patch: { assignee: { agentId: forgePilotAgentId, kind: 'captain' } },
            serverId: board.seed.serverId,
        }
    );
    await retireIssueAssignments(connection.db, {
        issueId: created.issue.id,
        serverId: board.seed.serverId,
    });
    return updated.issue;
}
