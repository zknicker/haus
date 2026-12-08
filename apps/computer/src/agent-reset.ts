import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { driveFolderLayout } from './drive/folder-state.ts';
import { settleDriveFolder } from './drive/turn-sync.ts';
import { removeTree } from './remove-tree.ts';
import {
    ensureAgentWorkspace,
    exists,
    resetWorkspaceContents,
    workspaceVolumePaths,
} from './workspace-volumes/workspace-volume.ts';

export async function resetAgentState(input: {
    agentId: string;
    dataRoot: string;
    serverId: string;
}): Promise<void> {
    const agentRoot = join(input.dataRoot, 'servers', input.serverId, 'agents', input.agentId);
    await settleDriveFolder(agentRoot);
    await rm(driveFolderLayout(agentRoot, input.agentId).stateFile, { force: true });
    if (await exists(workspaceVolumePaths(agentRoot).manifest)) {
        await ensureAgentWorkspace({ agentRoot, dataRoot: input.dataRoot });
    }
    const workspace = workspaceVolumePaths(agentRoot).path;
    const kept = new Set([
        join(workspace, 'drive-refused'),
        ...((await exists(join(agentRoot, 'runtime', 'drive-seed.json')))
            ? []
            : legacyRoots(agentRoot)),
    ]);
    await resetWorkspaceContents(agentRoot, kept);
    await Promise.all(
        ['home', 'runtime', 'skills', '.agent-runs', 'session.json']
            .map((entry) => join(agentRoot, entry))
            .filter((path) => !kept.has(path))
            .map((path) => removeTree(path))
    );
}

function legacyRoots(agentRoot: string) {
    const workspace = join(agentRoot, 'workspace');
    return [
        join(workspace, 'MEMORY.md'),
        join(workspace, 'notes'),
        join(workspace, 'pages'),
        join(agentRoot, 'skills'),
        join(workspace, 'workbench'),
    ];
}
