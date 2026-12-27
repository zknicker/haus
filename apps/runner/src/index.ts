#!/usr/bin/env bun
import { parseRunnerConfig, type RunnerConfig } from './config.ts';
import { type DispatchLedger, openDispatchLedger } from './dispatch/ledger.ts';
import { drainRunner } from './drain-runner.ts';
import { systemInvocationClock } from './invocations/invocation-clock.ts';
import { createJournalUploads, type JournalUploads } from './journal/journal-uploads.ts';
import { type ConnectionBook, createConnectionBook } from './model-connections/connection-book.ts';
import { createCapacityReader } from './model-connections/connection-capacity.ts';
import type { RunnerLink } from './run-context.ts';
import { openServerLink } from './server-link.ts';
import { createTurnHost } from './turn/turn-host.ts';

const pruneIntervalMs = 60 * 60 * 1000;
const capacitySweepMs = 60 * 1000;
let attached: ReturnType<typeof openServerLink> | null = null;

if (process.argv[2] === '__mcp-executor') {
    await (await import('@haus/mcp-executor/worker')).runMcpExecutorWorker();
} else {
    const config = parseRunnerConfig(process.env);
    const log = (line: string) => process.stderr.write(`${line}\n`);
    const ledger = openDispatchLedger(config.dataDir);
    const book = createConnectionBook();
    const link: RunnerLink = { send: (frame) => attached?.link.send(frame) };
    const capacity = createCapacityReader({
        book,
        link,
        log,
        sources: { dataDir: config.dataDir },
    });
    setInterval(() => void capacity.sweep(), capacitySweepMs).unref();
    const journal = createJournalUploads({
        dataDir: config.dataDir,
        environment: process.env,
        log,
        runnerToken: config.runnerToken,
    });
    const turnHost = createTurnHost({ book, capacity, config, journal, ledger, link });
    const shutdown = async (signal: NodeJS.Signals) => {
        log(`Runner received ${signal}; closing warm sessions and the Server link.`);
        void attached?.close();
        await turnHost.close();
        process.exit(0);
    };
    let isDraining = false;
    process.on('SIGTERM', async () => {
        if (attached && !isDraining) {
            isDraining = true;
            await drainRunner({
                clock: systemInvocationClock,
                link: attached,
                log,
                turns: turnHost.turns,
            });
        }
        await shutdown('SIGTERM');
    });
    process.once('SIGINT', shutdown);
    await startRunner({ book, config, journal, ledger, turnHost });
}

async function startRunner(input: {
    book: ConnectionBook;
    config: RunnerConfig;
    journal: JournalUploads;
    ledger: DispatchLedger;
    turnHost: ReturnType<typeof createTurnHost>;
}) {
    const { book, config, journal, ledger, turnHost } = input;
    await turnHost.recover(await ledger.recover());
    await ledger.prune();
    setInterval(() => void ledger.prune(), pruneIntervalMs).unref();
    const link = openServerLink({ book, config, journal, ledger, turnHost });
    attached = link;
    process.stderr.write(`Runner connecting to ${config.serverUrl}.\n`);
    await link.ready;
    process.stderr.write('Runner attached to the Server.\n');
}
