import type { CodexItem, CodexUsage } from './codex-messages.ts';

export class CodexAnswers {
    private hasBegun = false;
    private tokensBefore: number | null = null;
    private total: number | null = null;
    isCompacting = false;

    constructor(private contextTokens: number | null) {}

    get compaction() {
        const { contextTokens: tokensAfter, tokensBefore } = this;
        return tokensBefore === null ? {} : { tokensAfter, tokensBefore };
    }

    started({ type }: CodexItem) {
        this.isCompacting = type === 'contextCompaction';
        if (this.isCompacting) {
            this.tokensBefore = this.contextTokens;
        }
        this.hasBegun ||= !(this.isCompacting || type === 'userMessage');
    }

    countsAnother({ last, total }: CodexUsage) {
        const grew = this.total === null ? this.hasBegun : total.totalTokens > this.total;
        this.total = total.totalTokens;
        this.contextTokens = last.totalTokens;
        return grew && last.inputTokens + last.outputTokens > 0;
    }
}
