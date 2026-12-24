import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { DevServer, DevServerStopAnswer, DevServersReport } from '@haus/api';
import type { ProcessRegistry } from '../invocations/processes/process-registry.ts';
import { endProcessTree } from '../process-tree.ts';
import { serialized } from '../serialized.ts';
import { answersWithPage } from './listening-ports.ts';
import { listOwnedListeners, type OwnedListener } from './owned-listeners.ts';

interface AskedPort {
    asks: number;
    isPage: boolean;
    nextAskAt: number;
    server: DevServer;
}

const lookEveryMs = 3000;
const maxAsks = 8;
const stopGraceMs = 5000;
const watchAfterCommandMs = 30_000;

export function createDevServers(input: {
    agentsRoot: string;
    lookEveryMs?: number;
    processes: Pick<ProcessRegistry, 'leaders' | 'stopLeader'>;
    send: (frame: DevServersReport) => boolean;
}) {
    const asked = new Map<string, AskedPort>();
    let reported = '[]';
    let timer: ReturnType<typeof setTimeout> | null = null;
    let watchUntil = 0;

    const ownedListeners = () =>
        listOwnedListeners({
            isAgent: (agentId) => existsSync(join(input.agentsRoot, agentId)),
            leaders: input.processes.leaders(),
        });

    const servers = () =>
        [...asked.values()]
            .filter(({ isPage }) => isPage)
            .map(({ server }) => server)
            .sort((a, b) => a.agentId.localeCompare(b.agentId) || a.port - b.port);

    const report = () => input.send({ servers: servers(), type: 'dev-servers' });

    function look() {
        return serialized(`dev-servers:${input.agentsRoot}`, async () => {
            const owned = await ownedListeners();
            const found = new Map(
                owned.map(({ agentId, port }) => [`${agentId}:${port}`, { agentId, port }])
            );
            for (const key of asked.keys()) {
                if (!found.has(key)) {
                    asked.delete(key);
                }
            }
            await Promise.all([...found].map(([key, server]) => ask(key, server)));
            const now = JSON.stringify(servers());
            if (now !== reported) {
                reported = now;
                report();
            }
        });
    }

    async function ask(key: string, server: DevServer) {
        const entry = asked.get(key) ?? { asks: 0, isPage: false, nextAskAt: 0, server };
        asked.set(key, entry);
        if (entry.isPage || entry.asks === maxAsks || Date.now() < entry.nextAskAt) {
            return;
        }
        entry.asks += 1;
        entry.nextAskAt = Date.now() + 1000 * 2 ** entry.asks;
        entry.isPage = await answersWithPage(server.port);
    }

    function lookSoon() {
        timer ??= setTimeout(() => {
            look()
                .catch((cause: unknown) => {
                    console.error(
                        `Could not look for dev servers: ${cause instanceof Error ? cause.message : cause}`
                    );
                })
                .finally(() => {
                    timer = null;
                    if (
                        asked.size > 0 ||
                        input.processes.leaders().size > 0 ||
                        Date.now() < watchUntil
                    ) {
                        lookSoon();
                    }
                });
        }, input.lookEveryMs ?? lookEveryMs);
        timer.unref();
    }

    const listenersOf = async ({ agentId, port }: DevServer) =>
        (await ownedListeners()).filter(
            (listener) => listener.agentId === agentId && listener.port === port
        );

    const owns = async (server: DevServer) => (await listenersOf(server)).length > 0;

    async function end(listeners: readonly OwnedListener[]) {
        const known = listeners.flatMap(({ startedAs }) => startedAs);
        const groups = new Set(known.map(({ group }) => group));
        await Promise.all([
            ...[...groups].map((group) => input.processes.stopLeader(group)),
            endProcessTree({ known, root: null }, stopGraceMs),
        ]);
        await look();
    }

    return {
        commandRan: () => {
            watchUntil = Date.now() + watchAfterCommandMs;
            lookSoon();
        },
        connected: () => {
            if (servers().length > 0) {
                report();
            }
            lookSoon();
        },
        owns,
        stop: async (server: DevServer) => {
            await end(await listenersOf(server));
            return (await owns(server))
                ? ({
                      error: `localhost:${server.port} is still running. Try again in a moment.`,
                      kind: 'failed',
                  } satisfies DevServerStopAnswer)
                : ({ kind: 'stopped' } satisfies DevServerStopAnswer);
        },
        stopAgent: async (agentId: string) => {
            const listeners = (await ownedListeners()).filter(
                (listener) => listener.agentId === agentId
            );
            if (listeners.length > 0) {
                await end(listeners);
            }
        },
    };
}
export type DevServers = ReturnType<typeof createDevServers>;
