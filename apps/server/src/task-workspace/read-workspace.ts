import type { TaskWorkspaceView } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import type { HausUser } from '../users/haus-user.ts';
import { askWorkspace, type WorkspaceConnections, workspaceStanding } from './ask-workspace.ts';
import { toRunViews } from './run-views.ts';
import { readWorkspaceAccess, type WorkspaceScope } from './workspace-access.ts';
import { TaskWorkspaceRefusalError } from './workspace-errors.ts';

export async function readTaskWorkspace(
    db: Pick<HausDatabase, 'select'>,
    connections: WorkspaceConnections,
    member: HausUser | null,
    input: WorkspaceScope
) {
    const access = await readWorkspaceAccess(db, member, input);
    const { computerId, repository } = access;
    if (access.agentId === null) {
        return { repository, state: 'no-repo' } satisfies TaskWorkspaceView;
    }
    const standing = workspaceStanding(connections, computerId);
    if (computerId === null || standing !== 'online') {
        return {
            repository,
            state: standing === 'outdated' ? 'outdated' : 'offline',
        } satisfies TaskWorkspaceView;
    }
    const answer = await askWorkspace(connections, access, { kind: 'read' }).catch(
        (cause: unknown) => {
            if (cause instanceof TaskWorkspaceRefusalError && cause.reason === 'unavailable') {
                return null;
            }
            throw cause;
        }
    );
    if (answer === null) {
        return { repository, state: 'offline' } satisfies TaskWorkspaceView;
    }
    const { workspace } = answer;
    if (repository === null && workspace.checkouts.length === 0) {
        return { repository, state: 'no-repo' } satisfies TaskWorkspaceView;
    }
    return {
        canOpen: access.canOpen,
        canRun: access.canRun,
        computerId,
        repository,
        state: 'ready',
        workspace: { ...workspace, runs: await toRunViews(db, access, workspace.runs) },
    } satisfies TaskWorkspaceView;
}
