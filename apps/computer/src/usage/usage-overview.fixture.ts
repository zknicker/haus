import type { UsageOverview } from '@haus/api';
import type { readComputerUsage } from './read-usage.ts';

export function usageAt(capturedAt: string) {
    const usage: UsageOverview = {
        capturedAt,
        claude: usageError('claude'),
        codex: {
            provider: 'codex',
            snapshot: {
                capturedAt,
                creditsBalance: null,
                planType: 'pro',
                provider: 'codex',
                source: 'chatgpt-wham-usage',
                windows: [],
            },
            status: 'ok',
        },
        connectedProviders: ['openai-codex'],
        grok: usageError('grok'),
        openRouter: { error: null, overview: unconfiguredOpenRouter(), status: 'ok' },
    };
    return usage;
}

export function claudeSnapshotAt(capturedAt: string) {
    return {
        capturedAt,
        extraUsage: null,
        provider: 'claude',
        source: 'anthropic-oauth-usage',
        subscriptionType: 'max',
        windows: [],
    } satisfies Extract<UsageOverview['claude'], { status: 'ok' }>['snapshot'];
}

function unconfiguredOpenRouter() {
    return {
        days: 30,
        keys: [],
        message: 'Not configured',
        note: null,
        series: [],
        status: 'unconfigured' as const,
        totalByokUsageUsd: 0,
        totalRequests: 0,
        totalUsageUsd: 0,
    };
}

export function claudeOnlyReadOptions(
    loadClaudeUsage: NonNullable<Parameters<typeof readComputerUsage>[0]>['loadClaudeUsage']
) {
    return {
        loadClaudeUsage,
        loadCodexUsage: async () => {
            throw new Error('No Codex session');
        },
        loadGrokUsage: async () => {
            throw new Error('No Grok session');
        },
        loadOpenRouterUsage: async () => unconfiguredOpenRouter(),
        logUsageFailure: () => undefined,
    } satisfies Parameters<typeof readComputerUsage>[0];
}

function usageError<T extends 'claude' | 'grok'>(provider: T) {
    return {
        error: { code: 'auth' as const, message: 'Unavailable.', name: 'UsageError' },
        provider,
        status: 'error' as const,
    };
}
