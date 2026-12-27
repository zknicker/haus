import type { AgentReasoningEffort } from '@haus/api';
import { failed, type McpToolSpecs } from '../codex/codex-tools.ts';
import {
    IDLE_COMPACTION_TIMEOUT_MS,
    type IdleCompactionOwner,
    type IdleCompactionResult,
    type IdleCompactionSnapshot,
    ONE_HOUR_CACHE_MS,
} from '../idle-compaction/idle-compaction.ts';
import { estimateTokens, type HarnessContext } from '../turn/context-snapshot.ts';
import type { RuntimeTokenUsage } from '../turn/turn-event.ts';
import type { AcpClient } from './acp-client.ts';
import { antigravityUsage } from './antigravity-events.ts';
import { reportedFailure } from './antigravity-failure.ts';
import type { AntigravityLoginHold } from './antigravity-login-use.ts';
import type { AntigravityMessages } from './antigravity-messages.ts';
import { antigravityModel } from './antigravity-models.ts';
import { chooseModel } from './antigravity-process.ts';

export class AntigravityThread {
    owner: IdleCompactionOwner | null = null;
    private sample: { readonly activityAt: number; readonly contextTokens: number } | null = null;
    private readonly toolTokens: number;

    constructor(
        readonly client: AcpClient,
        readonly hold: AntigravityLoginHold,
        readonly threadId: string,
        private input: {
            compactAtTokens: number;
            effort: AgentReasoningEffort;
            messages: AntigravityMessages;
            minTokens: number;
            modelId: string;
            tools: McpToolSpecs;
        }
    ) {
        this.toolTokens = estimateTokens(JSON.stringify(input.tools));
    }

    get alive() {
        return this.client.alive;
    }

    get compactAtTokens() {
        return this.input.compactAtTokens;
    }

    get contextTokens() {
        return this.sample?.contextTokens ?? null;
    }

    get messages() {
        return this.input.messages;
    }

    get pid() {
        return this.client.pid;
    }

    close() {
        return this.client.close();
    }

    async think(effort: AgentReasoningEffort) {
        if (effort !== this.input.effort) {
            await chooseModel(this.client, this.threadId, this.input.modelId, effort);
            this.input = { ...this.input, effort };
        }
    }

    contextUsage() {
        const usage: HarnessContext = {
            compactAtTokens: this.input.compactAtTokens,
            contextWindow: antigravityModel(this.input.modelId).contextWindow,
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
            nearUsageLimit: false,
        };
        return snapshot;
    }

    async compact() {
        const startedAt = new Date();
        const tokensBefore = this.contextTokens;
        this.hold.working();
        const usage = await this.runCompaction().finally(() => this.hold.idle());
        this.sample = null;
        this.messages.compactedWhileIdle();
        const result: IdleCompactionResult = {
            costUsd: null,
            endedAt: new Date(),
            modelId: this.input.modelId,
            startedAt,
            tokensAfter: null,
            tokensBefore,
            usage,
        };
        return result;
    }

    private async runCompaction() {
        const { client, threadId } = this;
        let failure: string | null = null;
        let usage: RuntimeTokenUsage | null = null;
        const stopListening = client.listen(threadId, {
            allows: () => false,
            call: () => Promise.resolve(failed('No Haus run is active for this tool call.')),
            update(update) {
                usage = antigravityUsage(update) ?? usage;
                if (update.sessionUpdate === 'agent_message_chunk') {
                    failure ??= textOf(update.content);
                }
            },
        });
        const timer = setTimeout(() => void client.close(), IDLE_COMPACTION_TIMEOUT_MS);
        try {
            await client.request('session/prompt', {
                prompt: [{ text: '/compact', type: 'text' }],
                sessionId: threadId,
            });
        } finally {
            clearTimeout(timer);
            stopListening();
        }
        if (failure !== null || !usage) {
            throw new Error(failure ?? 'Antigravity did not compact.');
        }
        return usage;
    }
}

function textOf(content: unknown) {
    const text =
        typeof content === 'object' && content && 'text' in content ? String(content.text) : '';
    return reportedFailure(text) ?? text;
}
