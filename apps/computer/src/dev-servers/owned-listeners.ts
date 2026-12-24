import { listProcesses, type ListedProcess, type TrackedProcess } from '../process-tree.ts';
import { listListeners } from './listening-ports.ts';
import { readProcessFacts } from './started-by.ts';

export interface OwnedListener {
    agentId: string;
    port: number;
    startedAs: TrackedProcess[];
}

export async function listOwnedListeners(input: {
    isAgent: (agentId: string) => boolean;
    leaders: ReadonlyMap<number, string>;
}) {
    const [listeners, processes] = await Promise.all([listListeners(), listProcesses()]);
    const byPid = new Map(processes.map((entry) => [entry.pid, entry]));
    const lines = new Map(listeners.map(({ pid }) => [pid, lineage(pid, byPid)]));
    const facts = await readProcessFacts([
        ...new Set([...lines.values()].flatMap((line) => line.map(({ pid }) => pid))),
    ]);
    const starter = ({ group, pid }: ListedProcess) =>
        facts.get(pid)?.startedBy ?? input.leaders.get(group) ?? null;

    const ports = new Map<number, (OwnedListener | null)[]>();
    for (const { pid, port } of listeners) {
        const line = lines.get(pid) ?? [];
        const starters = line.map(starter);
        const agentId = starters.find((id) => id !== null) ?? null;
        const owned =
            agentId !== null && input.isAgent(agentId) && !facts.get(pid)?.isAutomatedBrowser
                ? { agentId, port, startedAs: line.slice(0, starters.lastIndexOf(agentId) + 1) }
                : null;
        ports.set(port, [...(ports.get(port) ?? []), owned]);
    }
    return [...ports.values()].flatMap((sharing) => {
        const owned = sharing.filter((entry) => entry !== null);
        const [first] = owned;
        return first &&
            owned.length === sharing.length &&
            owned.every(({ agentId }) => agentId === first.agentId)
            ? [
                  {
                      ...first,
                      startedAs: owned.flatMap(({ startedAs }) => startedAs),
                  } satisfies OwnedListener,
              ]
            : [];
    });
}

function lineage(pid: number, byPid: ReadonlyMap<number, ListedProcess>) {
    const line: ListedProcess[] = [];
    for (
        let entry = byPid.get(pid);
        entry && entry.pid > 1 && !line.includes(entry);
        entry = byPid.get(entry.parent)
    ) {
        line.push(entry);
    }
    return line;
}
