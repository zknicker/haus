import { antigravityAccount } from '../antigravity/antigravity-account.ts';
import { createAntigravityHarness } from '../antigravity/antigravity-driver.ts';
import { createClaudeHarness } from '../claude/claude-driver.ts';
import { createCodexHarness } from '../codex/codex-driver.ts';
import { codexSignIn } from '../codex/codex-sign-in.ts';
import type { RunnerConfig } from '../config.ts';
import { createIdleCompactionReporter } from '../idle-compaction/idle-compaction-reporter.ts';
import type { IdleCompactionGate } from '../idle-compaction/idle-compaction-scheduler.ts';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { CapacityReader } from '../model-connections/connection-capacity.ts';
import { createPiHarness } from '../pi/pi-driver.ts';
import { connectionModels, piProviderFor } from '../pi/pi-models.ts';
import type { RunnerLink } from '../run-context.ts';
import { createMemoryRoom } from './memory-room.ts';
import type { RuntimeDriverFactory, RuntimeLaunch } from './runtime-driver.ts';

export type HarnessConfig = Pick<
    RunnerConfig,
    'dataDir' | 'maxAntigravity' | 'maxClaude' | 'maxCodex' | 'maxWarm'
>;

export function createHarnesses(input: {
    agentBusy: (agentId: string) => boolean;
    book: ConnectionBook;
    capacity?: CapacityReader;
    config: HarnessConfig;
    link: RunnerLink;
    log: (line: string) => void;
}) {
    const { capacity, config } = input;
    const hooks = createIdleCompactionReporter({
        agentBusy: input.agentBusy,
        link: input.link,
        log: input.log,
    });
    const memory = createMemoryRoom();
    const claude = createClaudeHarness({
        hooks,
        maxClaude: config.maxClaude,
        maxWarm: config.maxWarm,
        memory,
        ...(capacity
            ? { onCapacity: (connection, windows) => capacity.observed(connection, windows) }
            : {}),
    });
    const models = ({ connection }: RuntimeLaunch) =>
        connectionModels({
            book: input.book,
            connectionId: connection.id,
            link: input.link,
            provider: piProviderFor(connection.provider),
        });
    const codex = createCodexHarness({
        hooks,
        log: input.log,
        maxCodex: config.maxCodex,
        maxWarm: config.maxWarm,
        memory,
        signIn: (launch) =>
            codexSignIn({
                book: input.book,
                connectionId: launch.connection.id,
                refresher: models(launch),
            }),
    });
    const pi = createPiHarness({ log: input.log, maxWarm: config.maxWarm, models });
    const antigravity = createAntigravityHarness({
        account: ({ connection }, profile) =>
            antigravityAccount({ connection, dataDir: config.dataDir, profile }),
        hooks,
        log: input.log,
        loginUse: input.book.loginUse,
        maxAntigravity: config.maxAntigravity,
        maxWarm: config.maxWarm,
        memory,
    });
    const factories = {
        antigravity: antigravity.factory,
        'claude-agent-sdk': claude.factory,
        'codex-app-server': codex.factory,
        'pi-durable': pi.factory,
    } as const;
    const factory: RuntimeDriverFactory = (launch) => factories[launch.harness](launch);
    return {
        close() {
            claude.close();
            return Promise.all([antigravity.close(), codex.close(), pi.close()]);
        },
        factory,
        setIdleCompaction(gate: IdleCompactionGate) {
            antigravity.setIdleCompaction(gate);
            claude.setIdleCompaction(gate);
            codex.setIdleCompaction(gate);
        },
        release(agentId: string) {
            return Promise.all([
                antigravity.release(agentId),
                claude.release(agentId),
                codex.release(agentId),
                pi.release(agentId),
            ]);
        },
    };
}
