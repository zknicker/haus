import { readTraceText } from './turn-trace-values.ts';

export interface HausImageCall {
    readonly cost: string | null;
    readonly failed: boolean;
    readonly modelId: string | null;
    readonly modelName: string | null;
    readonly phase: 'start' | 'wait';
    readonly workspacePath: string | null;
}

const imageCommand = /(?:^|[\s;&|])haus\s+image\s+(generate|wait)(?=\s|$)/u;
const startLine = /Image generation (?:started|already requested) with (.+?)\.\s+Generation ID:/u;

export function readHausImageCall(script: string, output: unknown) {
    const phase = imageCommand.exec(script)?.[1];
    if (phase !== 'generate' && phase !== 'wait') {
        return null;
    }
    const text = readTraceText(output) ?? '';
    const receipt = readReceipt(text);
    const modelId =
        /--model(?:=|\s+)(\S+)/u.exec(script)?.[1]?.replace(/^['"]|['"]$/gu, '') ?? null;
    const printedModel =
        phase === 'generate' ? (startLine.exec(text)?.[1] ?? null) : (receipt.get('model') ?? null);
    return {
        cost: receipt.get('cost') ?? null,
        failed: phase === 'wait' && text.includes('Image generation failed'),
        modelId,
        modelName: displayName(printedModel, modelId),
        phase: phase === 'generate' ? 'start' : 'wait',
        workspacePath: workspaceRelative(receipt.get('path') ?? receipt.get('workspace path')),
    } satisfies HausImageCall | null;
}

export function hausImageLabels(call: HausImageCall) {
    const target = call.modelName ?? call.modelId;
    const suffix = target ? ` · ${target}` : '';
    if (call.phase === 'start') {
        return { past: `Started${suffix}`, present: `Starting${suffix}` } satisfies {
            past: string;
            present: string;
        };
    }
    return {
        past: `${call.failed ? 'Generation failed' : 'Generated'}${suffix}`,
        present: `Generating${suffix}`,
    } satisfies { past: string; present: string };
}

function readReceipt(text: string) {
    const lines = new Map<string, string>();
    for (const line of text.split('\n')) {
        const match = /^\s*([A-Za-z][A-Za-z ]{1,24}):\s*(.+?)\s*$/u.exec(line);
        if (match?.[1] && match[2] && !lines.has(match[1].toLowerCase())) {
            lines.set(match[1].toLowerCase(), match[2]);
        }
    }
    return lines;
}

function displayName(printed: string | null, modelId: string | null) {
    if (!printed) {
        return null;
    }
    const name = printed.replace(/\s*\([^)]*\)\s*$/u, '').trim();
    return name.length === 0 || name === modelId ? null : name;
}

function workspaceRelative(path: string | undefined) {
    return path && !path.startsWith('/') ? path : null;
}
