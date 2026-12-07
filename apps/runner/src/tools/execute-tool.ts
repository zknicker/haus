import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGENT_DISPATCH_OUTCOME_UNKNOWN } from '@haus/api';
import { executeMcpCode } from '@haus/mcp-executor';
import * as z from 'zod';
import type { RunDispatches } from '../dispatch/dispatch-id.ts';
import type { ToolOutcome } from '../run-context.ts';
import { type McpClient, McpToolError } from './mcp-client.ts';

const searchSchema = z.object({ query: z.string().max(200).default('') }).strict();
const describeSchema = z.object({ name: z.string().min(1).max(256) }).strict();
const callSchema = describeSchema.extend({ args: z.unknown() });
const topLevelMachineTools = new Set(['browser', 'desktop']);

const runnerEntrypoint = join(dirname(fileURLToPath(import.meta.url)), '..', 'index.ts');

export async function runExecute(input: {
    code: string;
    dispatches: RunDispatches;
    mcp: McpClient;
    signal: AbortSignal;
    toolCallId: string;
}) {
    try {
        const value = await executeMcpCode({
            code: input.code,
            command: { args: [runnerEntrypoint, '__mcp-executor'], executable: process.execPath },
            invoke: async ({ path, args, signal }) => {
                try {
                    signal.throwIfAborted();
                    return await invokePath(path, args, signal, input);
                } catch (cause) {
                    signal.throwIfAborted();
                    return { error: errorOf(cause, path) };
                }
            },
            signal: input.signal,
        });
        return {
            content: [{ text: JSON.stringify(value ?? null), type: 'text' }],
            isError: false,
        } satisfies ToolOutcome;
    } catch (cause) {
        input.signal.throwIfAborted();
        return {
            content: [
                { text: cause instanceof Error ? cause.message : String(cause), type: 'text' },
            ],
            isError: true,
        } satisfies ToolOutcome;
    }
}

async function invokePath(
    path: string,
    args: unknown,
    signal: AbortSignal,
    input: {
        dispatches: RunDispatches;
        mcp: McpClient;
        toolCallId: string;
    }
) {
    if (path === 'search') {
        const { query } = searchSchema.parse(args);
        return await input.mcp.search(query, signal);
    }
    if (path === 'describe') {
        const { name } = describeSchema.parse(args);
        if (topLevelMachineTools.has(name)) {
            return topLevelToolError(name);
        }
        const tool = await input.mcp.describe(name, signal);
        return (
            tool ?? {
                error: {
                    code: 'MCP_DENIED',
                    message: 'That MCP tool is not currently available to this Agent.',
                },
            }
        );
    }
    if (path !== 'call') {
        return {
            error: {
                code: 'INVALID_TOOL',
                message: 'Use tools.search, tools.describe, or tools.call.',
            },
        };
    }
    const call = callSchema.parse(args);
    if (topLevelMachineTools.has(call.name)) {
        return topLevelToolError(call.name);
    }
    const key = await input.dispatches.open(input.toolCallId, 'mcp-call');
    try {
        const result = await input.mcp.invoke(call.name, call.args, key, signal);
        await input.dispatches.finish(key, 'completed');
        return result;
    } catch (cause) {
        const answered =
            cause instanceof McpToolError && cause.code !== AGENT_DISPATCH_OUTCOME_UNKNOWN;
        await input.dispatches.finish(key, answered ? 'failed' : 'unknown');
        throw cause;
    }
}

function topLevelToolError(name: string) {
    return {
        error: {
            code: 'USE_TOP_LEVEL_TOOL',
            message: `\`${name}\` is a top-level tool. Call \`${name}\` directly with \`{ args, computer? }\` instead of \`execute\`.`,
        },
    };
}

function errorOf(cause: unknown, path: string) {
    if (cause instanceof McpToolError && cause.code === AGENT_DISPATCH_OUTCOME_UNKNOWN) {
        return {
            code: cause.code,
            message:
                'This call may or may not have reached the tool. Check its effects before calling it again.',
        };
    }
    if (cause instanceof McpToolError) {
        return { code: cause.code, message: cause.message };
    }
    if (cause instanceof z.ZodError) {
        return {
            code: 'INVALID_ARGUMENTS',
            message: formatArgumentError(path, cause),
        };
    }
    return {
        code: 'MCP_UNAVAILABLE',
        message: 'The MCP request failed. Try a narrower request or check the connection.',
    };
}

function formatArgumentError(path: string, error: z.ZodError) {
    const expected = expectedShapeOf(path);
    const detail = error.issues
        .slice(0, 3)
        .map((issue) =>
            issue.path.length > 0 ? `${issue.path.join('.')}: ${issue.message}` : issue.message
        )
        .join('; ');
    return detail ? `${expected} ${detail}` : expected;
}

function expectedShapeOf(path: string) {
    switch (path) {
        case 'search':
            return 'Expected tools.search({ query }).';
        case 'describe':
            return 'Expected tools.describe({ name }).';
        case 'call':
            return 'Expected tools.call({ name, args }).';
        default:
            return 'Arguments must match the documented tool schema.';
    }
}
