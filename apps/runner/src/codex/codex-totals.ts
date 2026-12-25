import { codexThreadUsage } from './codex-messages.ts';

export class CodexTotals {
    private readonly threads = new Map<string, { grew: boolean; total: number }>();

    readonly observe = (params: unknown) => {
        const { threadId, tokenUsage } = codexThreadUsage.parse(params);
        const total = tokenUsage.total.totalTokens;
        const { last } = tokenUsage;
        this.threads.set(threadId, {
            grew:
                total > (this.threads.get(threadId)?.total ?? 0) &&
                last.inputTokens + last.outputTokens > 0,
            total,
        });
    };

    grew(threadId: string) {
        return this.threads.get(threadId)?.grew ?? false;
    }
}
