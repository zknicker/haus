import { type RunnerToolDescriptions, runnerToolDescriptions } from '@haus/agent-prompt';
import * as z from 'zod';
import type { RunTools, ToolOutcome } from '../run-context.ts';
import { computerTargetBounds, computerTargetDescription } from '../tools/computer-target.ts';
import { webFetch } from '../web/web-fetch.ts';
import { mendedArgs, withinOutputLimit } from './codex-tool-limits.ts';

export const computer = z
    .string()
    .min(computerTargetBounds.minLength)
    .max(computerTargetBounds.maxLength)
    .describe(computerTargetDescription)
    .optional();

const commandArgs = z
    .array(z.string().max(32_768))
    .min(1)
    .max(100)
    .describe('At most 100 arguments.');

export interface CodexToolCall {
    readonly args?: unknown;
    readonly callId: string;
    readonly name: string;
    readonly signal: AbortSignal;
}

type RunCodexTool = (
    tools: RunTools,
    callId: string,
    args: unknown,
    signal: AbortSignal
) => Promise<ToolOutcome>;

export function codexTool<Schema extends z.ZodType>(
    parameters: Schema,
    run: (
        tools: RunTools,
        callId: string,
        args: z.output<Schema>,
        signal: AbortSignal
    ) => Promise<ToolOutcome>
) {
    const inputSchema = z.toJSONSchema(parameters, { io: 'input' });
    const execute: RunCodexTool = async (tools, callId, args, signal) => {
        const parsed = parameters.safeParse(mendedArgs(args, inputSchema.properties));
        return parsed.success
            ? withinOutputLimit(await run(tools, callId, parsed.data, signal))
            : failed(`Invalid arguments: ${z.prettifyError(parsed.error)}`);
    };
    return { execute, inputSchema };
}

const codexTools = {
    apply_patch: codexTool(
        z.object({ computer, input: z.string().min(1) }),
        (tools, callId, args, signal) => tools.applyPatch(callId, args, signal)
    ),
    browser: codexTool(z.object({ args: commandArgs, computer }), (tools, callId, args, signal) =>
        tools.browser(callId, args, signal)
    ),
    desktop: codexTool(z.object({ args: commandArgs, computer }), (tools, callId, args, signal) =>
        tools.desktop(callId, args, signal)
    ),
    execute: codexTool(z.object({ code: z.string().min(1) }), (tools, callId, args, signal) =>
        tools.execute(callId, args, signal)
    ),
    process_kill: codexTool(
        z.object({ computer, processId: z.string().min(1) }),
        (tools, callId, args, signal) => tools.processKill(callId, args, signal)
    ),
    process_read: codexTool(
        z.object({ afterSeq: z.int().min(0), computer, processId: z.string().min(1) }),
        (tools, callId, args, signal) => tools.processRead(callId, args, signal)
    ),
    shell: codexTool(
        z.object({
            background: z.boolean().optional(),
            command: z.array(z.string()).min(1),
            computer,
            timeout_ms: z.int().min(1).max(600_000).describe('At most 600000.').optional(),
            workdir: z.string().min(1).optional(),
        }),
        (tools, callId, args, signal) => tools.shell(callId, args, signal)
    ),
    subagent: codexTool(
        z.object({
            description: z.string().min(1).max(120).describe('At most 120 characters.'),
            prompt: z.string().min(1).max(32_000).describe('At most 32,000 characters.'),
        }),
        (tools, callId, args, signal) => tools.subagent(callId, args, signal)
    ),
    view_image: codexTool(
        z.object({ computer, path: z.string().min(1) }),
        (tools, callId, args, signal) => tools.viewImage(callId, args, signal)
    ),
    web_fetch: codexTool(
        z.object({ url: z.string().min(1) }),
        async (_tools, _callId, args, signal) => await webFetch({ signal, url: args.url })
    ),
} satisfies Partial<Record<keyof typeof runnerToolDescriptions, unknown>>;

export function codexToolSpecs(descriptions: RunnerToolDescriptions = runnerToolDescriptions) {
    return Object.entries(codexTools).map(([name, tool]) => ({
        description: descriptions[name as keyof typeof codexTools],
        inputSchema: tool.inputSchema,
        name,
    }));
}

export type CodexToolSpecs = ReturnType<typeof codexToolSpecs>;

export type McpToolSpecs = readonly {
    readonly description: string;
    readonly inputSchema: object;
    readonly name: string;
}[];

export function runCodexTool(tools: RunTools, call: CodexToolCall) {
    if (!Object.hasOwn(codexTools, call.name)) {
        return Promise.resolve(failed(`Haus has no tool named ${call.name}.`));
    }
    const tool = codexTools[call.name as keyof typeof codexTools];
    return tool.execute(tools, call.callId, call.args, call.signal);
}

export function failed(reason: unknown) {
    const text = reason instanceof Error ? reason.message : String(reason);
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: true };
    return outcome;
}
