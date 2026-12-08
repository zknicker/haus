import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { AgentRetireCommand } from '@haus/api';
import { driveFolderLayout } from './drive/folder-state.ts';
import { removeTree } from './remove-tree.ts';
import { removeAgentWorktrees } from './repos/agent-worktrees.ts';
import { detachMountsUnder } from './workspace-volumes/computer-volumes.ts';
import type { WorkspaceDisk } from './workspace-volumes/disk-image.ts';
import { releaseWorkspace, withStorageLock } from './workspace-volumes/storage-ledger.ts';
import type { DetachPacing } from './workspace-volumes/volume-detach.ts';
import {
    detachAgentWorkspace,
    exists,
    workspaceVolumePaths,
} from './workspace-volumes/workspace-volume.ts';

export const retirableAgentId = /^agt_[A-Za-z0-9_-]{16}$/u;

export function parseAgentRetireCommand(frame: unknown): AgentRetireCommand | null {
    if (
        !isRecord(frame) ||
        frame.type !== 'agent-retire' ||
        typeof frame.agentId !== 'string' ||
        !retirableAgentId.test(frame.agentId)
    ) {
        return null;
    }
    return { agentId: frame.agentId, type: 'agent-retire' };
}

export async function purgeRetiredAgent(input: {
    agentId: string;
    dataRoot: string;
    disk?: WorkspaceDisk | null;
    pacing?: DetachPacing;
    serverId: string;
}): Promise<void> {
    if (!retirableAgentId.test(input.agentId)) {
        throw new Error('Invalid Agent id.');
    }
    if (!/^srv_[A-Za-z0-9_-]{16}$/u.test(input.serverId)) {
        throw new Error('Invalid Server id.');
    }
    await removeAgentWorktrees(input).catch((error: unknown) => {
        console.error(
            `Agent ${input.agentId}'s worktrees were not all checked: ${error instanceof Error ? error.message : error}`
        );
    });
    const agentRoot = join(input.dataRoot, 'servers', input.serverId, 'agents', input.agentId);
    const volume = {
        ...(input.disk === undefined ? {} : { disk: input.disk }),
        ...(input.pacing ? { pacing: input.pacing } : {}),
    };
    if (await exists(workspaceVolumePaths(agentRoot).manifest)) {
        await detachAgentWorkspace({ agentRoot, onBusy: 'force', ...volume });
    } else if (await exists(workspaceVolumePaths(agentRoot).image)) {
        throw new Error('Workspace image is unverified; recover it before retirement.');
    }
    const stuck = await detachMountsUnder({ dataRoot: input.dataRoot, root: agentRoot, ...volume });
    if (stuck.length > 0) {
        throw new Error(`Agent partition kept: ${stuck.join(', ')} is still mounted.`);
    }
    await rm(driveFolderLayout(agentRoot, input.agentId).stateFile, { force: true });
    await removeTree(agentRoot);
    await withStorageLock(input.dataRoot, () => releaseWorkspace(input.dataRoot, agentRoot));
}

export function reportRetirementError(agentId: string, error: unknown) {
    console.error(
        `Agent ${agentId} retirement did not finish; its partition and workspace reservation remain until the Server replays retirement: ${error instanceof Error ? error.message : error}`
    );
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
