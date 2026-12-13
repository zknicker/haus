import { traceTextMaxChars } from './turn-trace-values.ts';

export type TraceJsonContainer = readonly unknown[] | Readonly<Record<string, unknown>>;

export type TraceJsonNode =
    | {
          readonly children: readonly TraceJsonNode[];
          readonly id: string;
          readonly kind: 'array' | 'object';
          readonly label: string;
          readonly level: number;
          readonly summary: string;
          readonly value: TraceJsonContainer;
      }
    | {
          readonly id: string;
          readonly kind: 'boolean' | 'null' | 'number' | 'string';
          readonly label: string;
          readonly level: number;
          readonly text: string;
          readonly value: unknown;
      };

export function readTraceJson(value: unknown) {
    if (typeof value === 'string') {
        return parseJsonContainer(value);
    }
    return (isContainer(value) ? value : null) satisfies TraceJsonContainer | null;
}

export function buildTraceJsonNodes(container: TraceJsonContainer, path = '$', level = 1) {
    const nodes: TraceJsonNode[] = readEntries(container).map<TraceJsonNode>(([key, value]) => {
        const id = Array.isArray(container) ? `${path}[${key}]` : `${path}[${JSON.stringify(key)}]`;
        if (isContainer(value)) {
            return {
                children: buildTraceJsonNodes(value, id, level + 1),
                id,
                kind: Array.isArray(value) ? 'array' : 'object',
                label: key,
                level,
                summary: summarizeTraceJson(value),
                value,
            };
        }
        return { id, kind: scalarKind(value), label: key, level, text: formatScalar(value), value };
    });
    return nodes;
}

export function summarizeTraceJson(container: TraceJsonContainer) {
    if (Array.isArray(container)) {
        return `[${container.length}]`;
    }
    const keys = Object.keys(container).length;
    return `{${keys} ${keys === 1 ? 'key' : 'keys'}}`;
}

export function readTraceJsonOpenIds(nodes: readonly TraceJsonNode[], depth = traceJsonOpenDepth) {
    const ids: string[] = nodes.flatMap<string>((node) =>
        node.kind === 'array' || node.kind === 'object'
            ? node.level <= depth && node.children.length <= traceJsonOpenMaxChildren
                ? [node.id, ...readTraceJsonOpenIds(node.children, depth)]
                : []
            : []
    );
    return ids;
}

export const traceJsonStringChars = 120;

export function truncateTraceJsonString(text: string) {
    if (text.length <= traceJsonStringChars) {
        return { hiddenChars: 0, text } satisfies { hiddenChars: number; text: string };
    }
    return {
        hiddenChars: text.length - traceJsonStringChars,
        text: `${text.slice(0, traceJsonStringChars)}…`,
    } satisfies { hiddenChars: number; text: string };
}

export function formatTraceJsonCopy(value: unknown) {
    return typeof value === 'string' ? value : (JSON.stringify(value, null, 2) ?? 'null');
}

const traceJsonOpenDepth = 1;
const traceJsonOpenMaxChildren = 50;

function parseJsonContainer(text: string) {
    const trimmed = text.trim();
    if (trimmed.length > traceTextMaxChars || !/^[[{]/.test(trimmed)) {
        return null;
    }
    try {
        const parsed: unknown = JSON.parse(trimmed);
        return (isContainer(parsed) ? parsed : null) satisfies TraceJsonContainer | null;
    } catch {
        return null;
    }
}

function isContainer(value: unknown): value is TraceJsonContainer {
    if (Array.isArray(value)) {
        return true;
    }
    if (typeof value !== 'object' || value === null) {
        return false;
    }
    const prototype = Object.getPrototypeOf(value);
    return prototype === Object.prototype || prototype === null;
}

function readEntries(container: TraceJsonContainer) {
    if (Array.isArray(container)) {
        return container.map((value, index) => [String(index), value]);
    }
    return Object.entries(container).filter(
        ([, value]) => value !== undefined && typeof value !== 'function'
    );
}

function scalarKind(value: unknown) {
    if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
        return typeof value as 'boolean' | 'number' | 'string';
    }
    return 'null' satisfies 'boolean' | 'null' | 'number' | 'string';
}

function formatScalar(value: unknown) {
    if (typeof value === 'string') {
        return value;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
        return String(value);
    }
    return 'null';
}
