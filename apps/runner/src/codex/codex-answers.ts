import type { CodexItem, CodexTokens } from './codex-messages.ts';

export class CodexAnswers {
    private tokensBefore: number | null = null;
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
    }

    measured({ totalTokens }: CodexTokens) {
        this.contextTokens = totalTokens;
    }
}
