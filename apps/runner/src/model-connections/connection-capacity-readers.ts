import type { ModelConnectionCapacityWindow, RunnerModelConnection } from '@haus/api';
import {
    CodexUsageAuthError,
    CodexUsageRequestError,
    type CodexUsageWindowId,
    getCodexUsage,
} from '@haus/codex-usage';
import {
    AntigravitySignedOutError,
    readAntigravityUsage,
} from '../antigravity/antigravity-usage.ts';

export interface CapacitySources {
    readonly antigravity?: readonly string[];
    readonly chatgptUrl?: string;
    readonly dataDir: string;
}

export type ReadFailure =
    | { readonly kind: 'failed' }
    | { readonly kind: 'rate-limited'; readonly retryAfterMs: number | null }
    | { readonly kind: 'refused' };

export function readsCapacity(connection: RunnerModelConnection) {
    const { credential, provider } = connection;
    return (
        (provider === 'chatgpt' && credential.kind === 'oauth') ||
        credential.kind === 'antigravity-login'
    );
}

export async function readWindows(
    connection: RunnerModelConnection,
    readAt: Date,
    sources: CapacitySources
) {
    const { credential } = connection;
    if (credential.kind === 'antigravity-login') {
        return await readAntigravityUsage({
            ...(sources.antigravity ? { command: sources.antigravity } : {}),
            dataDir: sources.dataDir,
            loginId: credential.loginId,
        });
    }
    if (!(connection.provider === 'chatgpt' && credential.kind === 'oauth')) {
        throw new Error(
            `A ${connection.provider} ${credential.kind} connection has no capacity reader.`
        );
    }
    const { access, accountId, expires } = credential.credential;
    if (expires <= readAt.getTime()) {
        throw new Error('The access token has expired; the next turn refreshes it.');
    }
    const usage = await getCodexUsage({
        credentials: {
            accessToken: access,
            accountId: typeof accountId === 'string' ? accountId : null,
            lastRefresh: null,
            refreshToken: null,
        },
        now: readAt,
        ...(sources.chatgptUrl ? { usageUrl: sources.chatgptUrl } : {}),
    });
    return usage.windows.map((window) => capacityWindow(window, chatgptLabels[window.id]));
}

export function readFailure(error: unknown) {
    if (error instanceof CodexUsageAuthError || error instanceof AntigravitySignedOutError) {
        const refused: ReadFailure = { kind: 'refused' };
        return refused;
    }
    if (error instanceof CodexUsageRequestError && error.status === 429) {
        const limited: ReadFailure = { kind: 'rate-limited', retryAfterMs: error.retryAfterMs };
        return limited;
    }
    const failed: ReadFailure = { kind: 'failed' };
    return failed;
}

function capacityWindow(
    window: { id: string; resetsAt: string | null; usedPercent: number },
    label: string
) {
    const resetsAt = window.resetsAt === null ? Number.NaN : Date.parse(window.resetsAt);
    const mapped: ModelConnectionCapacityWindow = {
        id: window.id,
        label,
        resetsAt: Number.isFinite(resetsAt) ? new Date(resetsAt).toISOString() : null,
        usedPercent: window.usedPercent,
    };
    return mapped;
}

const chatgptLabels: Record<CodexUsageWindowId, string> = {
    'current-session': '5-hour',
    'current-week': 'Weekly',
};
