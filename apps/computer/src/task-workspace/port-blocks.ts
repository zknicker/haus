import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { readJsonFile, writeDurableJson } from '../durable-json.ts';
import { withPidLock } from '../pid-lock.ts';
import { worktreesRoot } from '../repos/layout.ts';
import { directories } from '../repos/repo-clones.ts';
import { linkedAdminDir } from '../repos/worktree-marker.ts';
import { listWorktrees } from '../repos/worktree.ts';
import { listeningPorts } from './listening-ports.ts';

const firstPort = 13_000;
const blockSize = 10;
const blockCount = 600;
const portsFile = 'haus-ports.json';
const portsSchema = z.object({ portBase: z.number().int().min(1024).max(65_526) });

export async function worktreePortBase(dataRoot: string, worktree: string) {
    const admin = await linkedAdminDir(worktree);
    if (admin === null || !existsSync(admin)) {
        throw new Error('This folder is no longer a Haus worktree. Check the repo out again.');
    }
    return (await readPortBase(admin)) ?? (await claimPortBase({ admin, dataRoot, worktree }));
}

async function claimPortBase(claim: { admin: string; dataRoot: string; worktree: string }) {
    const { admin, dataRoot, worktree } = claim;
    await mkdir(dataRoot, { recursive: true });
    return await withPidLock(
        join(dataRoot, 'workspace-ports.lock'),
        {
            busyMessage: 'Another Haus Computer is still choosing ports. Try again.',
            pollMs: 50,
            timeoutMs: 15_000,
        },
        async () => {
            const claimed = await readPortBase(admin);
            if (claimed !== null) {
                return claimed;
            }
            const portBase = freeBlock(worktree, await heldBlocks(dataRoot));
            await writeDurableJson(join(admin, portsFile), { portBase });
            return portBase;
        }
    );
}

async function readPortBase(admin: string) {
    const parsed = portsSchema.safeParse(
        await readJsonFile(join(admin, portsFile)).catch(() => null)
    );
    return parsed.success ? parsed.data.portBase : null;
}

async function heldBlocks(dataRoot: string) {
    const held = new Set([...(await listeningPorts())].map(blockOf));
    for (const serverId of await directories(join(dataRoot, 'servers'))) {
        for (const { path } of await listWorktrees(worktreesRoot(dataRoot, serverId))) {
            const admin = await linkedAdminDir(path);
            const portBase = admin === null ? null : await readPortBase(admin);
            if (portBase !== null) {
                held.add(blockOf(portBase));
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
