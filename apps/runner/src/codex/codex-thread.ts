import {
    IDLE_COMPACTION_TIMEOUT_MS,
    type IdleCompactionOwner,
    type IdleCompactionResult,
    type IdleCompactionSnapshot,
    ONE_HOUR_CACHE_MS,
} from '../idle-compaction/idle-compaction.ts';
import { estimateTokens, type HarnessContext } from '../turn/context-snapshot.ts';
import type { CodexAccount } from './codex-account.ts';
import { codexItemParams, codexTurnCompletedParams, codexUsageParams } from './codex-messages.ts';
import type { CodexProcess } from './codex-process.ts';
import type { CodexToolNews } from './codex-tool-news.ts';
import { type CodexToolSpecs, failed } from './codex-tools.ts';

export class CodexThread {
    owner: IdleCompactionOwner | null = null;
    private sample: { readonly activityAt: number; readonly contextTokens: number } | null = null;
    private readonly toolTokens: number;

    constructor(
        readonly process: CodexProcess,
        readonly threadId: string,
        private readonly input: {
            account: CodexAccount | null;
            minTokens: number;
            modelId: string;
            toolNews: CodexToolNews | null;
            tools: CodexToolSpecs;
        }
    ) {
        this.toolTokens = estimateTokens(JSON.stringify(input.tools));
    }

    get account() {
        return this.input.account;
    }

    get alive() {
        return this.process.rpc.alive;
    }

    get contextTokens() {
        return this.sample?.contextTokens ?? null;
    }

    get toolNews() {
        return this.input.toolNews;
    }

    get pid() {
        return this.process.rpc.pid;
    }

    close() {
        return this.process.rpc.close();
    }

    contextUsage() {
        const usage: HarnessContext = {
            ...this.process.context,
            kind: 'window',
            toolTokens: this.toolTokens,
        };
        return Promise.resolve(usage);
    }

    sampled(contextTokens: number) {
        this.sample = { activityAt: Date.now(), contextTokens };
    }

    idleCompactionSnapshot() {
        if (!this.sample) {
            return null;
        }
        const snapshot: IdleCompactionSnapshot = {
            ...this.sample,
            cacheTtlMs: ONE_HOUR_CACHE_MS,
            minTokens: this.input.minTokens,
            nearUsageLimit: this.process.nearUsageLimit(),
        };
        return snapshot;
    }

    async compact() {
        const startedAt = new Date();
        const tokensBefore = this.contextTokens;
        const tokensAfter = await this.runCompaction();
        if (this.sample && tokensAfter !== null) {
            this.sample = { ...this.sample, contextTokens: tokensAfter };
        }
        const result: IdleCompactionResult = {
            costUsd: null,
            endedAt: new Date(),
            modelId: this.input.modelId,
            startedAt,
            tokensAfter,
            tokensBefore,
            usage: null,
        };
        return result;
    }

    private async runCompaction() {
        const { rpc } = this.process;
        const done = Promise.withResolvers<number | null>();
        done.promise.catch(() => undefined);
        let compacted = false;
        let tokensAfter: number | null = null;
        const stopListening = rpc.listen(this.threadId, {
            call: () => Promise.resolve(failed('No Haus run is active for this tool call.')),
            notification(method, params) {
                switch (method) {
                    case 'item/completed':
                        compacted ||=
                            codexItemParams.parse(params).item.type === 'contextCompaction';
                        return;
                    case 'thread/tokenUsage/updated':
                        tokensAfter = codexUsageParams.parse(params).tokenUsage.last.totalTokens;
                        return;
                    case 'turn/completed': {
                        const { error } = codexTurnCompletedParams.parse(params).turn;
                        return compacted && !error
                            ? done.resolve(tokensAfter)
                            : done.reject(new Error(error?.message ?? 'Codex did not compact.'));
                    }
                    default:
                        return;
                }
            },
        });
        const timer = setTimeout(() => {
            done.reject(new Error('Codex did not finish compacting in time.'));
            void rpc.close();
        }, IDLE_COMPACTION_TIMEOUT_MS);
        try {
            await rpc.request('thread/compact/start', { threadId: this.threadId });
            return await Promise.race([
                done.promise,
                rpc.exited.then((error) => {
                    throw error;
                }),
            ]);
        } finally {
            clearTimeout(timer);
            stopListening();
        }
    }
}
