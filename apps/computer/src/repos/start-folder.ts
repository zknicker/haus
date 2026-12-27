import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { worktreePath } from './layout.ts';

export function agentStartFolder(
    dataRoot: string,
    input: { agentId: string; serverId: string; startRepo: string | null }
) {
    const { agentId, serverId, startRepo } = input;
    const worktree = startRepo && worktreePath(dataRoot, serverId, agentId, startRepo);
    return worktree && existsSync(join(worktree, '.git'))
        ? worktree
        : join(dataRoot, 'servers', serverId, 'agents', agentId, 'workspace');
}
