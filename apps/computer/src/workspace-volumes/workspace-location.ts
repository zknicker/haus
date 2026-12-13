import { lstat, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { WorkspaceDisk } from './disk-image.ts';
import { isMissing } from './storage-ledger.ts';

export interface WorkspaceLocation {
    agentRoot: string;
    dataRoot: string;
    disk?: WorkspaceDisk | null;
}

export function workspaceVolumePaths(agentRoot: string) {
    return {
        image: join(agentRoot, 'workspace.sparsebundle'),
        manifest: join(agentRoot, 'workspace-volume.json'),
        path: join(agentRoot, 'workspace'),
    };
}

export async function assertEmptyMountpoint(path: string) {
    if ((await exists(path)) && (await readdir(path)).length > 0) {
        throw new Error('Unmounted workspace contains files; refusing to hide them with a mount.');
    }
}

export async function mountUuid(disk: WorkspaceDisk, path: string) {
    return (await exists(path)) ? disk.mountedUuid(path) : null;
}

export async function exists(path: string) {
    try {
        await lstat(path);
        return true;
    } catch (error) {
        if (isMissing(error)) {
            return false;
        }
        throw error;
    }
}
