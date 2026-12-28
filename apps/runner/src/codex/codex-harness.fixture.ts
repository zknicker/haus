import type { IdleCompactionHooks } from '../idle-compaction/idle-compaction-scheduler.ts';
import type { ConnectionBook } from '../model-connections/connection-book.ts';
import type { RunnerLink } from '../run-context.ts';
import { cleanups } from '../runner-test-server.ts';
import { createMemoryRoom } from '../turn/memory-room.ts';
import { createCodexHarness } from './codex-driver.ts';
import type { CodexSettings } from './codex-home.ts';
import { type CodexSignIn, codexSignIn } from './codex-sign-in.ts';
import type { CodexThread } from './codex-thread.ts';
import type { CodexToolSpecs } from './codex-tools.ts';

export interface CodexHarnessOptions {
    readonly authUrl?: string;
    readonly hooks?: Partial<IdleCompactionHooks<CodexThread>>;
    readonly largestWarmBytes?: number;
    readonly maxCodex?: number;
    readonly settings?: CodexSettings;
    readonly signIn?: Partial<CodexSignIn>;
    readonly toolSpecs?: () => CodexToolSpecs;
}

export function codexHarnessOn(
    origin: string,
    input: CodexHarnessOptions & {
        book: ConnectionBook;
        link: RunnerLink;
        log: (line: string) => void;
    }
) {
    const { authUrl = origin, book, link, log } = input;
    const harness = createCodexHarness({
        hooks: {
            busy: () => false,
            compacted: () => Promise.resolve(),
            failed: (_agentId, error) => log(String(error)),
            report: () => undefined,
            skipped: (_agentId, reason) => log(reason),
            ...input.hooks,
        },
        log,
        maxCodex: input.maxCodex ?? 2,
        maxWarm: 4,
        memory: createMemoryRoom(),
        ...(input.largestWarmBytes ? { largestWarmBytes: input.largestWarmBytes } : {}),
        settings: { origin, ...input.settings },
        signIn: (launch) => ({
            ...codexSignIn({ authUrl, book, connectionId: launch.connection.id, link }),
            ...input.signIn,
        }),
        ...(input.toolSpecs ? { toolSpecs: input.toolSpecs } : {}),
    });
    cleanups.push(async () => {
        await harness.close();
    });
    return harness;
}
