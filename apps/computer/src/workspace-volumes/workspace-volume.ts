import { lstat, mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { z } from 'zod';
import { removeTree } from '../remove-tree.ts';
import { hostWorkspaceDisk, type WorkspaceDisk } from './disk-image.ts';
import { isMissing, readJson, withStorageLock } from './storage-ledger.ts';
import {
    type BusyVolumePolicy,
    type DetachPacing,
    detachWorkspaceVolume,
} from './volume-detach.ts';
import { convertWorkspaceVolume, workspaceConversion } from './workspace-directory.ts';
import {
    exists,
    mountUuid,
    type WorkspaceLocation,
    workspaceVolumePaths,
} from './workspace-location.ts';

export {
    assertEmptyMountpoint,
    exists,
    mountUuid,
    type WorkspaceLocation,
    workspaceVolumePaths,
} from './workspace-location.ts';

export const workspaceVolumeSchema = z.object({
    capacityBytes: z.number().int().positive(),
    volumeUuid: z.string().min(1),
});
export interface WorkspaceState {
    kind: 'uncapped';
    path: string;
}

export function ensureAgentWorkspace(input: WorkspaceLocation) {
    return withStorageLock(input.dataRoot, () => ensureWorkspaceLocked(input));
}

export async function ensureWorkspaceLocked(input: WorkspaceLocation) {
    await mkdir(input.agentRoot, { recursive: true, mode: 0o700 });
    const conversion = await workspaceConversion(input);
    if (conversion && conversion.stage !== 'complete') {
        await convertWorkspaceVolume(input, conversion.volumeUuid);
    }
    const record = await readJson(
        workspaceVolumePaths(input.agentRoot).manifest,
        workspaceVolumeSchema
    );
    if (record) {
        await convertWorkspaceVolume(input, record.volumeUuid);
    }
    return await ensureUncappedWorkspace(input.agentRoot);
}

export async function resetWorkspaceContents(
    agentRoot: string,
    kept: ReadonlySet<string>,
    disk: WorkspaceDisk | null = hostWorkspaceDisk
) {
    const { manifest, path } = workspaceVolumePaths(agentRoot);
    const record = await readJson(manifest, workspaceVolumeSchema);
    if (!record) {
        if (await exists(workspaceVolumePaths(agentRoot).image)) {
            throw new Error('Workspace image is unverified; recover it before reset.');
        }
        await clearExcept(path, kept);
        return;
    }
    if ((await mountUuid(requireCappedDisk(disk), path)) !== record.volumeUuid) {
        throw new Error('Cannot reset an unmounted capped workspace.');
    }
    await clearExcept(path, kept);
}

async function clearExcept(path: string, kept: ReadonlySet<string>) {
    const entries = await readdir(path).catch((error: unknown) => {
        if (isMissing(error)) {
            return [];
        }
        throw error;
    });
    for (const entry of entries.filter((name) => !kept.has(join(path, name)))) {
        await removeTree(join(path, entry));
    }
}

export async function detachAgentWorkspace(input: {
    agentRoot: string;
    disk?: WorkspaceDisk | null;
    onBusy: BusyVolumePolicy;
    pacing?: DetachPacing;
}) {
    const { manifest, path } = workspaceVolumePaths(input.agentRoot);
    const record = await readJson(manifest, workspaceVolumeSchema);
    if (!record) {
        return null;
    }
    const disk = requireCappedDisk(input.disk === undefined ? hostWorkspaceDisk : input.disk);
    const mounted = await mountUuid(disk, path);
    if (mounted && mounted !== record.volumeUuid) {
        throw new Error('Cannot detach a foreign workspace volume.');
    }
    if (!mounted) {
        return null;
    }
    return await detachWorkspaceVolume({
        disk,
        mountpoint: path,
        onBusy: input.onBusy,
        ...(input.pacing ? { pacing: input.pacing } : {}),
    });
}

async function ensureUncappedWorkspace(agentRoot: string) {
    const { image, manifest, path } = workspaceVolumePaths(agentRoot);
    if ((await exists(manifest)) || (await exists(image))) {
        throw new Error('This workspace is a capped macOS volume; open it on macOS.');
    }
    await mkdir(path, { recursive: true, mode: 0o700 });
    const info = await lstat(path);
    if (!info.isDirectory() || info.isSymbolicLink()) {
        throw new Error('Workspace must be an ordinary directory.');
    }
    return { kind: 'uncapped', path } satisfies WorkspaceState;
}

function requireCappedDisk(disk: WorkspaceDisk | null) {
    if (!disk) {
        throw new Error('This workspace is a capped macOS volume; open it on macOS.');
    }
    return disk;
}
