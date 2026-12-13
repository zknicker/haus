import {
    OAuthError,
    ProtocolError,
    SdkError,
    SdkErrorCode,
    SdkHttpError,
    UnauthorizedError,
} from '@modelcontextprotocol/client';
import { McpDeniedError, McpUpstreamError } from './errors.ts';

export type McpClientFailureScope = 'operation' | 'session';
const SESSION_HTTP_STATUSES = new Set([401, 403, 404]);
const SESSION_CODES = new Set<string>([
    SdkErrorCode.ConnectionClosed,
    SdkErrorCode.NotConnected,
    SdkErrorCode.NotInitialized,
    SdkErrorCode.SendFailed,
]);

export const classifyMcpClientFailure: (cause: unknown) => McpClientFailureScope = (cause) => {
    if (cause instanceof McpUpstreamError) {
        return classifyUpstreamFailure(cause);
    }
    if (cause instanceof McpDeniedError || cause instanceof ProtocolError) {
        return 'operation' satisfies McpClientFailureScope;
    }
    if (cause instanceof UnauthorizedError || cause instanceof OAuthError) {
        return 'session' satisfies McpClientFailureScope;
    }
    if (cause instanceof SdkHttpError) {
        return (
            SESSION_HTTP_STATUSES.has(cause.status) ? 'session' : 'operation'
        ) satisfies McpClientFailureScope;
    }
    if (cause instanceof SdkError) {
        return (
            SESSION_CODES.has(cause.code) ? 'session' : 'operation'
        ) satisfies McpClientFailureScope;
    }
    if (cause instanceof Error && (cause.name === 'AbortError' || cause.name === 'TimeoutError')) {
        return 'operation' satisfies McpClientFailureScope;
    }
    return 'session' satisfies McpClientFailureScope;
};

function classifyUpstreamFailure(cause: McpUpstreamError) {
    if (cause.code === 'MCP_AUTH_REQUIRED') {
        return 'session' satisfies McpClientFailureScope;
    }
    if (cause.cause === undefined) {
        return (
            cause.code === 'MCP_TIMEOUT' ? 'operation' : 'session'
        ) satisfies McpClientFailureScope;
    }
    return classifyMcpClientFailure(cause.cause);
}
