export const thoughtPreviousLineCount = 4;
export const thoughtPreviousLineTtlMs = 10 * 60_000;

export interface ThoughtLineScope {
    chatId: string;
    computerId: string;
    requestId: string | null;
    runId: string;
}

export interface ThoughtPreviousLines {
    read(scope: ThoughtLineScope): readonly string[];
    remember(scope: ThoughtLineScope, text: string): void;
}

export function createThoughtPreviousLines(now: () => number = Date.now) {
    const lines = new Map<string, { at: number; texts: readonly string[] }>();
    return {
        read(scope) {
            const entry = lines.get(scopeKey(scope));
            return entry && now() - entry.at < thoughtPreviousLineTtlMs ? entry.texts : [];
        },
        remember(scope, text) {
            const at = now();
            for (const [key, entry] of lines) {
                if (at - entry.at >= thoughtPreviousLineTtlMs) {
                    lines.delete(key);
                }
            }
            const key = scopeKey(scope);
            const texts = [...(lines.get(key)?.texts ?? []), text].slice(-thoughtPreviousLineCount);
            lines.set(key, { at, texts });
        },
    } satisfies ThoughtPreviousLines;
}

function scopeKey(scope: ThoughtLineScope) {
    return `${scope.computerId}:${scope.runId}:${scope.requestId ?? ''}:${scope.chatId}`;
}
