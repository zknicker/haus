import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { withPidLock } from '../pid-lock.ts';
import { worktreesRoot } from '../repos/layout.ts';
import { directories } from '../repos/repo-clones.ts';
import { linkedAdminDir, readMarkerIn, recordPortBase } from '../repos/worktree-marker.ts';
import { listWorktrees } from '../repos/worktree.ts';
import { listeningPorts } from './listening-ports.ts';

const firstPort = 13_000;
const blockSize = 10;
const blockCount = 600;

export async function worktreePortBase(dataRoot: string, worktree: string) {
    const recorded = await readRecorded(worktree);
    return recorded.marker.portBase ?? (await claimPortBase(dataRoot, worktree));
}

async function claimPortBase(dataRoot: string, worktree: string) {
    await mkdir(dataRoot, { recursive: true });
    return await withPidLock(
        join(dataRoot, 'workspace-ports.lock'),
        {
            busyMessage: 'Another Haus Computer is still choosing ports. Try again.',
            pollMs: 50,
            timeoutMs: 15_000,
        },
        async () => {
            const { admin, marker } = await readRecorded(worktree);
            if (marker.portBase !== undefined) {
                return marker.portBase;
            }
            const portBase = freeBlock(worktree, await heldBlocks(dataRoot));
            await recordPortBase(admin, marker, portBase);
            return portBase;
        }
    );
}

async function readRecorded(worktree: string) {
    const admin = await linkedAdminDir(worktree);
    const marker = admin === null ? null : await readMarkerIn(admin);
    if (admin === null || marker === null) {
        throw new Error('This folder is no longer a Haus worktree. Check the repo out again.');
    }
    return { admin, marker };
}

async function heldBlocks(dataRoot: string) {
    const held = new Set([...(await listeningPorts())].map(blockOf));
    for (const serverId of await directories(join(dataRoot, 'servers'))) {
        for (const { path } of await listWorktrees(worktreesRoot(dataRoot, serverId))) {
            const admin = await linkedAdminDir(path);
            const marker = admin === null ? null : await readMarkerIn(admin);
            if (marker?.portBase !== undefined) {
                held.add(blockOf(marker.portBase));
            }
        }
    }
    return held;
}

function freeBlock(worktree: string, held: ReadonlySet<number>) {
    const start = createHash('sha256').update(worktree).digest().readUInt32BE() % blockCount;
    for (let step = 0; step < blockCount; step += 1) {
        const block = (start + step) % blockCount;
        if (!held.has(block)) {
            return firstPort + block * blockSize;
        }
    }
    throw new Error(
        `Every port block from ${firstPort} to ${firstPort + blockCount * blockSize - 1} on this Mac is taken.`
    );
}

function blockOf(port: number) {
    return Math.floor((port - firstPort) / blockSize);
}
