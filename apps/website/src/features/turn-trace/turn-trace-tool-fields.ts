import { type ExecutionToolKind, readExecutionToolKind } from '@haus/api';
import { readString } from './turn-trace-values.ts';

export type TurnTraceToolKind = ExecutionToolKind;

export interface TurnTraceToolFields {
    readonly changeEvent: string | null;
    readonly command: string | null;
    readonly connection: string | null;
    readonly content: string | null;
    readonly inputKeys: readonly string[];
    readonly kind: TurnTraceToolKind;
    readonly newText: string | null;
    readonly oldText: string | null;
    readonly path: string | null;
    readonly pattern: string | null;
    readonly query: string | null;
    readonly remoteTool: string | null;
    readonly replaceAll: boolean;
    readonly url: string | null;
}

export const blankToolFields = {
    changeEvent: null,
    command: null,
    connection: null,
    content: null,
    inputKeys: [],
    newText: null,
    oldText: null,
    path: null,
    pattern: null,
    query: null,
    remoteTool: null,
    replaceAll: false,
    url: null,
} as const;

export function readToolFields(name: string, input: Record<string, unknown>) {
    const kind = readExecutionToolKind(name);

    switch (kind) {
        case 'file-change':
            return {
                ...blankToolFields,
                changeEvent: readString(input.event),
                kind,
                path: readFilePath(input),
            } satisfies TurnTraceToolFields;
        case 'file-edit':
            return {
                ...blankToolFields,
                kind,
                newText: readString(input.new_string),
                oldText: readString(input.old_string),
                path: readFilePath(input),
                replaceAll: input.replace_all === true,
            } satisfies TurnTraceToolFields;
        case 'file-read':
            return {
                ...blankToolFields,
                kind,
                path: readFilePath(input),
            } satisfies TurnTraceToolFields;
        case 'file-write':
            return {
                ...blankToolFields,
                content: readString(input.content),
                kind,
                path: readFilePath(input),
            } satisfies TurnTraceToolFields;
        case 'mcp':
            return { ...blankToolFields, kind, ...readMcpName(name) } satisfies TurnTraceToolFields;
        case 'search':
            return {
                ...blankToolFields,
                kind,
                path: readFilePath(input),
                pattern: readString(input.pattern) ?? readString(input.glob),
            } satisfies TurnTraceToolFields;
        case 'shell':
            return {
                ...blankToolFields,
                command: readString(input.command) ?? readString(input.cmd),
                kind,
            } satisfies TurnTraceToolFields;
        case 'web':
            return {
                ...blankToolFields,
                kind,
                query: readString(input.query),
                url: readString(input.url) ?? readArgsUrl(input.args),
            } satisfies TurnTraceToolFields;
        default:
            return {
                ...blankToolFields,
                inputKeys: Object.keys(input).slice(0, 3),
                kind,
            } satisfies TurnTraceToolFields;
    }
}

function readMcpName(name: string) {
    const [connection, ...rest] = name.slice('mcp__'.length).split('__');
    const remoteTool = rest.join('__').replace(/_[0-9a-f]{6,}$/i, '');
    return {
        connection: connection && connection.length > 0 ? connection : null,
        remoteTool: remoteTool.length > 0 ? remoteTool : null,
    } satisfies { connection: string | null; remoteTool: string | null };
}

function readFilePath(input: Record<string, unknown>) {
    return readString(input.file_path) ?? readString(input.path) ?? readString(input.filePath);
}

function readArgsUrl(args: unknown) {
    if (!Array.isArray(args)) {
        return null;
    }
    const url = args.find((entry) => typeof entry === 'string' && /^https?:\/\//u.test(entry));
    return typeof url === 'string' ? url : null;
}
