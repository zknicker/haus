import { realpathSync } from 'node:fs';
import { join, sep } from 'node:path';
import type { WorkspacePortTaken } from '@haus/api';
import { portListener, workingFolderOf } from './listening-ports.ts';

const namedPort = [
    /EADDRINUSE[^\n]*:(\d{2,5})\b/iu,
    /address already in use[^\n]*:(\d{2,5})\b/iu,
    /:(\d{2,5})\b[^\n]*address already in use/iu,
    /port\s+(\d{2,5})\s+(?:is|was)\s+(?:already\s+)?(?:in use|taken|occupied|allocated)/iu,
    /is port (\d{2,5}) in use/iu,
    /:(\d{2,5})\b[^\n]*port is already allocated/iu,
];
const unnamedPort = /EADDRINUSE|address already in use|port is already (?:in use|allocated)/iu;

export async function findPortClash(input: {
    candidates: readonly number[];
    dataRoot: string;
    ownerOf: (pid: number) => string | null;
    text: string;
}) {
    const named = clashingPort(input.text);
    if (named !== null) {
        return { holder: await holderOf(named, input), port: named } satisfies WorkspacePortTaken;
    }
    if (unnamedPort.test(input.text)) {
        for (const port of input.candidates) {
            const holder = await holderOf(port, input);
            if (holder !== null) {
                return { holder, port } satisfies WorkspacePortTaken;
            }
        }
    }
    return null;
}

export function clashingPort(text: string) {
    for (const pattern of namedPort) {
        const port = Number(pattern.exec(text)?.[1]);
        if (port >= 1 && port <= 65_535) {
            return port;
        }
    }
    return null;
}

async function holderOf(
    port: number,
    input: { dataRoot: string; ownerOf: (pid: number) => string | null }
) {
    const listener = await portListener(port);
    if (listener === null) {
        return null;
    }
    const agentId =
        input.ownerOf(listener.pid) ??
        agentOfFolder(await workingFolderOf(listener.pid), input.dataRoot);
    return { ...listener, agentId };
}

function agentOfFolder(folder: string | undefined, dataRoot: string) {
    const root = join(realpathSync(dataRoot), 'servers') + sep;
    if (!folder?.startsWith(root)) {
        return null;
    }
    const [, kind, id] = folder.slice(root.length).split(sep);
    return kind === 'worktrees' && id ? id : null;
}
