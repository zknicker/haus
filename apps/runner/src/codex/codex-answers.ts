import type { CodexItem, CodexUsage } from './codex-messages.ts';

export class CodexAnswers {
    private hasBegun = false;
    private total: number | null = null;
    isCompacting = false;

    started({ type }: CodexItem) {
        this.isCompacting = type === 'contextCompaction';
        this.hasBegun ||= !(this.isCompacting || type === 'userMessage');
    }

    countsAnother({ last, total }: CodexUsage) {
        const grew = this.total === null ? this.hasBegun : total.totalTokens > this.total;
        this.total = total.totalTokens;
        return grew && last.inputTokens + last.outputTokens > 0;
    }
}
