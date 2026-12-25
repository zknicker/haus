import { createClaudeHarness } from '../claude/claude-driver.ts';
import { createCodexHarness } from '../codex/codex-driver.ts';
import { codexSignIn } from '../codex/codex-sign-in.ts';
import { createIdleCompactionReporter } from '../idle-compaction/idle-compaction-reporter.ts';
import type { IdleCompactionGate } from '../idle-compaction/idle-compaction-scheduler.ts';
import type { JournalUploads } from '../journal/journal-uploads.ts';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { CapacityReader } from '../model-connections/connection-capacity.ts';
import { createPiHarness } from '../pi/pi-driver.ts';
import { connectionModels, piProviderFor } from '../pi/pi-models.ts';
import type { RunnerLink } from '../run-context.ts';
import type { RuntimeDriverFactory, RuntimeLaunch } from './runtime-driver.ts';

export function createHarnesses(input: {
    agentBusy: (agentId: string) => boolean;
    book: ConnectionBook;
    capacity?: CapacityReader;
    journal?: JournalUploads;
    link: RunnerLink;
    log: (line: string) => void;
    maxClaude: number;
    maxCodex: number;
    maxWarm: number;
}) {
    const { capacity } = input;
    const hooks = createIdleCompactionReporter({
        agentBusy: input.agentBusy,
        link: input.link,
        log: input.log,
        ...(input.journal ? { uploads: input.journal } : {}),
    });
    const claude = createClaudeHarness({
        hooks,
        maxClaude: input.maxClaude,
        maxWarm: input.maxWarm,
        ...(capacity
            ? { onCapacity: (connection, windows) => capacity.observed(connection, windows) }
            : {}),
    });
    const models = ({ connection }: RuntimeLaunch) =>
        connectionModels({
            book: input.book,
            connectionId: connection.id,
            link: input.link,
            provider: piProviderFor(connection.provider, connection.credential.kind),
        });
    const codex = createCodexHarness({
        hooks,
        log: input.log,
        maxCodex: input.maxCodex,
        maxWarm: input.maxWarm,
        signIn: (launch) =>
            codexSignIn({
                book: input.book,
                connectionId: launch.connection.id,
                refresher: models(launch),
            }),
    });
    const pi = createPiHarness({ log: input.log, maxWarm: input.maxWarm, models });
    const factories = {
        'claude-agent-sdk': claude.factory,
        'codex-app-server': codex.factory,
        'pi-durable': pi.factory,
    } as const;
    const factory: RuntimeDriverFactory = (launch) => factories[launch.harness](launch);
    return {
        close() {
            claude.close();
            return Promise.all([codex.close(), pi.close()]);
        },
        factory,
        setIdleCompaction(gate: IdleCompactionGate) {
            claude.setIdleCompaction(gate);
            codex.setIdleCompaction(gate);
        },
        release(agentId: string) {
            return Promise.all([
                claude.release(agentId),
                codex.release(agentId),
                pi.release(agentId),
            ]);
        },
    };
}
