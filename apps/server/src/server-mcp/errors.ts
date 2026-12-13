import { Data } from 'effect';

export type McpUpstreamCode = 'MCP_AUTH_REQUIRED' | 'MCP_TIMEOUT' | 'MCP_UNAVAILABLE';

export class McpClientAcquireError extends Data.TaggedError('McpClientAcquireError')<{
    readonly cause: unknown;
}> {}

export class McpClientRetiredError extends Data.TaggedError('McpClientRetiredError') {}

export type McpIconIoOperation =
    | 'mcp.icon.fetch'
    | 'mcp.icon.response.inspect'
    | 'mcp.icon.reader.acquire'
    | 'mcp.icon.reader.cancel'
    | 'mcp.icon.reader.read'
    | 'mcp.icon.reader.release';

export class McpIconIoError extends Data.TaggedError('McpIconIoError')<{
    readonly cause: unknown;
    readonly operation: McpIconIoOperation;
}> {}

export class McpDeniedError extends Error {
    readonly code = 'MCP_DENIED';
}

export class McpReconnectRequiredError extends Error {
    constructor() {
        super('Reconnect this MCP server in Haus.');
        this.name = 'McpReconnectRequiredError';
    }
}

export type McpUpstreamFailureKind =
    | 'auth'
    | 'http_status'
    | 'jsonrpc'
    | 'other'
    | 'protocol'
    | 'timeout'
    | 'transport';

export class McpUpstreamError extends Error {
    readonly failureKind: McpUpstreamFailureKind;

    constructor(
        readonly code: McpUpstreamCode,
        message: string,
        options?: ErrorOptions & { failureKind?: McpUpstreamFailureKind }
    ) {
        super(message, options);
        this.name = 'McpUpstreamError';
        this.failureKind = options?.failureKind ?? defaultFailureKind(code);
    }
}

export type McpFailureKind = 'error' | 'mcp-tagged' | 'null' | 'object' | 'primitive';

export function mcpFailureKind(cause: unknown) {
    if (cause === null) {
        return 'null' satisfies McpFailureKind;
    }
    if (typeof cause !== 'object' && typeof cause !== 'function') {
        return 'primitive' satisfies McpFailureKind;
    }
    try {
        if (
            cause instanceof McpClientAcquireError ||
            cause instanceof McpClientRetiredError ||
            cause instanceof McpIconIoError
        ) {
            return 'mcp-tagged' satisfies McpFailureKind;
        }
        return (cause instanceof Error ? 'error' : 'object') satisfies McpFailureKind;
    } catch {
        return 'object' satisfies McpFailureKind;
    }
}

export function asMcpArguments(value: unknown) {
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
        return value as Record<string, unknown>;
    }
    throw new McpDeniedError('MCP tool arguments must be an object.');
}

function defaultFailureKind(code: McpUpstreamCode) {
    if (code === 'MCP_AUTH_REQUIRED') {
        return 'auth' satisfies McpUpstreamFailureKind;
    }
    return (code === 'MCP_TIMEOUT' ? 'timeout' : 'other') satisfies McpUpstreamFailureKind;
}
