import {
    type AgentExecutionOutline,
    type AgentExecutionOutlineEntry,
    EXECUTION_OUTLINES_MAX_RUNS,
} from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';

export function turnOutlinesKey(serverId: string, agentId: string) {
    return ['haus-turn-outlines', serverId, agentId] as const;
}

export function isSettledOutlineEntry(entry: AgentExecutionOutlineEntry) {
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
}) {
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
    return runIds.map<AgentExecutionOutlineEntry>(
        (runId) => known.get(runId) ?? fetched.get(runId) ?? { runId, status: 'missing' }
    );
}

export const indexOutlines: (
    entries: readonly AgentExecutionOutlineEntry[] | undefined
) => ReadonlyMap<string, AgentExecutionOutline> = (entries) => {
    const outlines = new Map<string, AgentExecutionOutline>();
    for (const entry of entries ?? []) {
        if (entry.status === 'available') {
            outlines.set(entry.runId, entry.outline);
        }
    }
    return outlines;
};

const readSettledEntries: (
    client: QueryClient,
    serverId: string,
    agentId: string
) => Map<string, AgentExecutionOutlineEntry> = (client, serverId, agentId) => {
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
};

export function createReadGate(limit: number) {
    let running = 0;
    const waiting: Array<() => void> = [];
    return async function run<T>(read: () => Promise<T>) {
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
