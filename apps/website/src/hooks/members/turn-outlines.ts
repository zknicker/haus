import {
    type AgentExecutionOutline,
    type AgentExecutionOutlineEntry,
    EXECUTION_OUTLINES_MAX_RUNS,
} from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';

export function turnOutlinesKey(serverId: string, agentId: string) {
    return ['haus-turn-outlines', serverId, agentId] as const;
}

export function isSettledOutlineEntry(entry: AgentExecutionOutlineEntry): boolean {
    return entry.status === 'available' && entry.outline.status !== 'running';
}

export async function readTurnOutlines({
    agentId,
    client,
    fetch,
    runIds,
    serverId,
}: {
    agentId: string;
    client: QueryClient;
    fetch: (runIds: string[]) => Promise<readonly AgentExecutionOutlineEntry[]>;
    runIds: readonly string[];
    serverId: string;
}): Promise<AgentExecutionOutlineEntry[]> {
    const known = readSettledEntries(client, serverId, agentId);
    const pending = runIds.filter((runId) => !known.has(runId));
    const fetched = new Map<string, AgentExecutionOutlineEntry>();
    for (let index = 0; index < pending.length; index += EXECUTION_OUTLINES_MAX_RUNS) {
        for (const entry of await fetch(
            pending.slice(index, index + EXECUTION_OUTLINES_MAX_RUNS)
        )) {
            fetched.set(entry.runId, entry);
        }
    }
    return runIds.map(
        (runId) => known.get(runId) ?? fetched.get(runId) ?? { runId, status: 'missing' }
    );
}

export function indexOutlines(
    entries: readonly AgentExecutionOutlineEntry[] | undefined
): ReadonlyMap<string, AgentExecutionOutline> {
    const outlines = new Map<string, AgentExecutionOutline>();
    for (const entry of entries ?? []) {
        if (entry.status === 'available') {
            outlines.set(entry.runId, entry.outline);
        }
    }
    return outlines;
}

function readSettledEntries(
    client: QueryClient,
    serverId: string,
    agentId: string
): Map<string, AgentExecutionOutlineEntry> {
    const settled = new Map<string, AgentExecutionOutlineEntry>();
    for (const [, entries] of client.getQueriesData<AgentExecutionOutlineEntry[]>({
        queryKey: turnOutlinesKey(serverId, agentId),
    })) {
        for (const entry of entries ?? []) {
            if (isSettledOutlineEntry(entry)) {
                settled.set(entry.runId, entry);
            }
        }
    }
    return settled;
}

export function createReadGate(limit: number) {
    let running = 0;
    const waiting: Array<() => void> = [];
    return async function run<T>(read: () => Promise<T>): Promise<T> {
        if (running >= limit) {
            await new Promise<void>((resolve) => waiting.push(resolve));
        } else {
            running += 1;
        }
        try {
            return await read();
        } finally {
            const next = waiting.shift();
            if (next) {
                next();
            } else {
                running -= 1;
            }
        }
    };
}
