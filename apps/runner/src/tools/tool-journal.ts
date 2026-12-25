import { shellCommandOf } from './shell-command.ts';

interface ContentPart {
    readonly text?: string;
    readonly type: string;
}

export function journaledInput(toolName: string, input: unknown) {
    if (toolName !== 'shell' || typeof input !== 'object' || input === null) {
        return input;
    }
    const { command, workdir, ...rest } = input as Record<string, unknown>;
    if (!isArgv(command)) {
        return input;
    }
    return {
        ...rest,
        command: shellCommandOf(command).script,
        ...(typeof workdir === 'string' ? { cwd: workdir } : {}),
    };
}

export function toolOutputOf(content: readonly ContentPart[]) {
    if (content.some((part) => part.type !== 'text')) {
        return content;
    }
    const text = textOf(content);
    try {
        const parsed: unknown = JSON.parse(text);
        return typeof parsed === 'object' && parsed !== null ? parsed : text;
    } catch {
        return text;
    }
}

export function textOf(content: string | readonly ContentPart[]) {
    return typeof content === 'string'
        ? content
        : content.map((part) => (part.type === 'text' ? (part.text ?? '') : '')).join('');
}

function isArgv(value: unknown): value is readonly string[] {
    return (
        Array.isArray(value) && value.length > 0 && value.every((part) => typeof part === 'string')
    );
}
