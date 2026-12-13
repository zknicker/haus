import { unwrapShellCommand } from '@haus/api';
import { type HausImageCall, hausImageLabels, readHausImageCall } from './turn-trace-haus-image.ts';
import { readTracePath, type TracePath } from './turn-trace-path.ts';
import type { TraceLabel } from './turn-trace-tense.ts';
import type { TurnTraceToolFields } from './turn-trace-tool-fields.ts';
import { formatTraceToolLabel } from './turn-trace-tool-label.ts';
import { readRecord, readString } from './turn-trace-values.ts';

export interface TurnTraceImage {
    readonly file: TracePath | null;
    readonly media: 'image' | 'video';
    readonly prompt: string | null;
    readonly workspacePath: string | null;
}

export function readHausImageStep(fields: TurnTraceToolFields, output: unknown) {
    return (
        fields.kind === 'shell' && fields.command
            ? readHausImageCall(unwrapShellCommand(fields.command), output)
            : null
    ) satisfies HausImageCall | null;
}

export function readToolLabels(
    fields: TurnTraceToolFields,
    name: string,
    hausImage: HausImageCall | null
) {
    return (
        hausImage ? hausImageLabels(hausImage) : formatTraceToolLabel(fields, name)
    ) satisfies TraceLabel;
}

export function readToolImage({
    fields,
    hausImage,
    input,
    name,
    output,
}: {
    fields: TurnTraceToolFields;
    hausImage: HausImageCall | null;
    input: unknown;
    name: string;
    output: unknown;
}) {
    if (hausImage) {
        return readHausImage(hausImage, input);
    }
    return (
        fields.kind === 'image' ? readImage(name, input, output) : null
    ) satisfies TurnTraceImage | null;
}

function readImage(name: string, input: unknown, output: unknown) {
    const record = readRecord(output);
    const path = readString(record?.path);
    const workspacePath = path && !path.startsWith('/') ? path : null;
    const display = path ?? readString(record?.savedPath);
    return {
        file: display ? readTracePath(display) : null,
        media: /video/u.test(name.toLowerCase()) ? 'video' : 'image',
        prompt: readString(readRecord(input)?.prompt) ?? readString(record?.revisedPrompt),
        workspacePath,
    } satisfies TurnTraceImage;
}

function readHausImage(call: HausImageCall, input: unknown) {
    return {
        file: call.workspacePath ? readTracePath(call.workspacePath) : null,
        media: 'image',
        prompt: readHeredocPrompt(readString(readRecord(input)?.command) ?? ''),
        workspacePath: call.workspacePath,
    } satisfies TurnTraceImage;
}

function readHeredocPrompt(command: string) {
    const lines = unwrapShellCommand(command).split('\n');
    const opener = /<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/u.exec(lines[0] ?? '');
    const delimiter = opener?.[2];
    if (!delimiter) {
        return null;
    }
    const body: string[] = [];
    for (const line of lines.slice(1)) {
        if (line.trim() === delimiter) {
            break;
        }
        body.push(line);
    }
    return body.length > 0 ? body.join('\n') : null;
}
