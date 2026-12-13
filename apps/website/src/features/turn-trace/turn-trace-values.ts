export interface TurnTraceShellOutput {
    readonly exitCode: number | null;
    readonly stderr: string | null;
    readonly stdout: string | null;
}

export const readTraceText: (value: unknown) => string | null = (value) => {
    if (typeof value === 'string') {
        return value.length > 0 ? value : null;
    }
    if (Array.isArray(value)) {
        const joined = value.map((entry) => readTraceText(entry)).filter(Boolean);
        return joined.length > 0 ? joined.join('\n') : null;
    }
    const record = readRecord(value);
    if (!record) {
        return null;
    }
    for (const key of [
        'output',
        'formatted_output',
        'text',
        'stdout',
        'content',
        'message',
        'result',
    ]) {
        const text = readTraceText(record[key]);
        if (text) {
            return text;
        }
    }
    return null;
};

export interface TurnTraceFileDiff {
    readonly after: string;
    readonly before: string;
}

export function readFileDiff(value: unknown, path: string | null) {
    const entries = (Array.isArray(value) ? value : [value])
        .map(readRecord)
        .filter((entry) => entry?.type === 'diff' && typeof entry.newText === 'string');
    const entry =
        entries.find((candidate) => path !== null && candidate?.path === path) ??
        (entries.length === 1 ? entries[0] : undefined);
    if (!entry) {
        return null;
    }
    return {
        after: entry.newText as string,
        before: typeof entry.oldText === 'string' ? entry.oldText : '',
    } satisfies TurnTraceFileDiff | null;
}

export function readTraceSources(value: unknown) {
    const entries = Array.isArray(value) ? value : readRecord(value)?.results;
    if (!Array.isArray(entries)) {
        return [] satisfies Array<{ title: string; url: string }>;
    }
    const sources: Array<{ title: string; url: string }> = [];
    for (const entry of entries.slice(0, 12)) {
        const record = readRecord(entry);
        const url = readString(record?.url);
        if (url) {
            sources.push({ title: readString(record?.title) ?? readHostname(url), url });
        }
    }
    return sources;
}

export function readShellOutput(value: unknown) {
    const record = readRecord(value);
    const exitCode = record?.exitCode ?? record?.exit_code;
    return {
        exitCode: typeof exitCode === 'number' ? exitCode : null,
        stderr: readString(record?.stderr),
        stdout: readTraceText(value),
    } satisfies TurnTraceShellOutput;
}

export const traceTextMaxChars = 20_000;

export function clampTraceText(value: string) {
    return (
        value.length > traceTextMaxChars
            ? { clipped: true, text: value.slice(0, traceTextMaxChars) }
            : { clipped: false, text: value }
    ) satisfies { clipped: boolean; text: string };
}

export function readHostname(url: string) {
    try {
        return new URL(url).hostname || url;
    } catch {
        return url;
    }
}

export function readString(value: unknown) {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : null;
}

export function readRecord(value: unknown) {
    return (
        typeof value === 'object' && value !== null && !Array.isArray(value)
            ? (value as Record<string, unknown>)
            : null
    ) satisfies Record<string, unknown> | null;
}

export function stableJson(value: unknown) {
    try {
        return JSON.stringify(value, null, 2) ?? null;
    } catch {
        return null;
    }
}

export function stripTerminalEscapes(text: string) {
    return text.replace(terminalEscapePattern, '');
}

const terminalEscapePattern = /\x1b\[[0-?]*[ -/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g;
