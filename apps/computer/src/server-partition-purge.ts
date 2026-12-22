import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { processExists } from './pid-lock.ts';
import { releasePartitionWorktrees } from './repos/partition-worktrees.ts';
import { closeAttachmentWorkspaces } from './task-workspace/attachment-workspaces.ts';
import {
    detachServerWorkspaces,
    listDirectories,
    releaseVacantReservations,
} from './workspace-volumes/computer-volumes.ts';
import type { WorkspaceDisk } from './workspace-volumes/disk-image.ts';
import { isMissing } from './workspace-volumes/storage-ledger.ts';
import type { DetachPacing } from './workspace-volumes/volume-detach.ts';

export const pendingPurgeMarker = 'pending-purge';

interface PurgeVolumes {
    disk?: WorkspaceDisk | null;
    pacing?: DetachPacing;
}

export async function deleteServerPartition(
    work: { close(): Promise<void>; writerSnapshot(): Promise<unknown>[] },
    partition: PurgeVolumes & { dataRoot: string; serverId: string }
) {
    const runsEnded = closeAttachmentWorkspaces(partition.serverId);
    await work.close().catch((error: unknown) => {
        console.error(`Server work did not drain cleanly before deletion: ${message(error)}`);
    });
    await runsEnded;
    await purgeServerPartition({ ...partition, pendingWriters: work.writerSnapshot() });
}

export async function purgeServerPartition(
    input: PurgeVolumes & {
        dataRoot: string;
        pendingWriters?: Iterable<Promise<unknown>>;
        serverId: string;
    }
) {
    if (!isServerId(input.serverId)) {
        throw new Error('Invalid Server id.');
    }
    await Promise.allSettled([...(input.pendingWriters ?? [])]);
    const partitionRoot = join(input.dataRoot, 'servers', input.serverId);
    if (await markPendingPurge(partitionRoot)) {
        const stuck = await detachServerWorkspaces({ ...input, onBusy: 'force' });
        if (stuck.length > 0) {
            throw new Error(
                `Server partition kept: ${stuck.length} workspace volume(s) are still mounted.`
            );
        }
        const keep = await releasePartitionWorktrees(input.dataRoot, input.serverId);
        await removePartition(partitionRoot, keep);
        if (keep.length > 0) {
            console.warn(
                `Kept ${keep.length} path(s) of deleted Server ${input.serverId} that hold unpushed work: ${keep.join(', ')}. Each later start retries them.`
            );
        }
    }
    await releaseVacantReservations(input.dataRoot);
}

export async function replayPendingServerPurges(input: PurgeVolumes & { dataRoot: string }) {
    const replayed: string[] = [];
    for (const serverId of await listDirectories(join(input.dataRoot, 'servers'))) {
        if (!isServerId(serverId)) {
            continue;
        }
        const owner = await readPurgeOwner(
            join(input.dataRoot, 'servers', serverId, pendingPurgeMarker)
        );
        if (owner === null || purgeInProgress(owner)) {
            continue;
        }
        try {
            await purgeServerPartition({ ...input, serverId });
            replayed.push(serverId);
            console.warn(`Finished the interrupted purge of deleted Server ${serverId}.`);
        } catch (error) {
            console.error(`Deleted Server ${serverId} is still not purged: ${message(error)}`);
        }
    }
    return replayed;
}

async function markPendingPurge(partitionRoot: string) {
    try {
        await writeFile(join(partitionRoot, pendingPurgeMarker), `${process.pid}\n`, {
            mode: 0o600,
        });
        return true;
    } catch (error) {
        if (isMissing(error)) {
            return false;
        }
        throw error;
    }
}

async function removePartition(partitionRoot: string, keep: readonly string[]) {
    await removeExcept(partitionRoot, keep);
    if (keep.length === 0) {
        await rm(partitionRoot, { force: true, recursive: true });
    }
}

async function removeExcept(folder: string, keep: readonly string[]) {
    for (const entry of await readdir(folder)) {
        const path = join(folder, entry);
        if (entry === pendingPurgeMarker || keep.includes(path)) {
            continue;
        }
        if (keep.some((kept) => kept.startsWith(`${path}/`))) {
            await removeExcept(path, keep);
        } else {
            await rm(path, { force: true, recursive: true });
        }
    }
}

async function readPurgeOwner(marker: string) {
    try {
        const owner = Number.parseInt(await readFile(marker, 'utf8'), 10);
        return Number.isSafeInteger(owner) && owner > 0 ? owner : 0;
    } catch (error) {
        if (isMissing(error)) {
            return null;
        }
        throw error;
    }
}

function purgeInProgress(owner: number) {
    return owner > 0 && owner !== process.pid && processExists(owner);
}

function isServerId(serverId: string) {
    return /^srv_[A-Za-z0-9_-]{16}$/u.test(serverId);
}

function message(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}
