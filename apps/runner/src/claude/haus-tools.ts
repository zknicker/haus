import { createSdkMcpServer, tool } from '@anthropic-ai/claude-agent-sdk';
import type { RunnerToolDescriptions } from '@haus/agent-prompt';
import type { InvocationOutcome } from '@haus/api';
import * as z from 'zod';
import type { RunTools, ToolOutcome } from '../run-context.ts';
import {
    commandPurposeDescription,
    computerTargetBounds,
    computerTargetDescription,
} from '../tools/computer-target.ts';
import { hausServerName } from './claude-tool-events.ts';

export const hausToolNames = [
    'bash',
    'str_replace_based_edit_tool',
    'browser',
    'desktop',
    'execute',
    'process_read',
    'process_kill',
    'subagent',
] as const;

export const hausAllowedTools = [
    ...hausToolNames.map((name) => `mcp__${hausServerName}__${name}`),
    'WebSearch',
    'WebFetch',
];

export class HausToolBinding {
    readonly invocations = new Map<string, InvocationOutcome>();
    tools: RunTools | null = null;

    bind(tools: RunTools) {
        this.tools = tools;
        this.invocations.clear();
    }

    async run(
        extra: unknown,
        call: (tools: RunTools, toolCallId: string, signal: AbortSignal) => Promise<ToolOutcome>
    ) {
        const toolCallId = toolUseIdOf(extra);
        const tools = this.tools;
        if (!(tools && toolCallId)) {
            return toolResult({
                content: [{ text: 'No Haus run is active for this tool call.', type: 'text' }],
                isError: true,
            });
        }
        const outcome = await call(tools, toolCallId, signalOf(extra));
        if (outcome.invocation) {
            this.invocations.set(toolCallId, outcome.invocation);
        }
        return toolResult(outcome);
    }
}

export function createHausMcpServer(
    binding: HausToolBinding,
    descriptions: RunnerToolDescriptions
) {
    return createSdkMcpServer({
        alwaysLoad: true,
        name: hausServerName,
        tools: [
            tool(
                'bash',
                descriptions.bash,
                {
                    background: z.boolean().optional(),
                    command: z.string().min(1),
                    computer: computerField,
                    description: z.string().describe(commandPurposeDescription).optional(),
                    timeout: z.number().int().positive().max(600_000).optional(),
                },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.bash(id, input, signal))
            ),
            tool(
                'str_replace_based_edit_tool',
                descriptions.str_replace_based_edit_tool,
                {
                    command: z.enum(['view', 'create', 'str_replace', 'insert']),
                    computer: computerField,
                    file_text: z.string().optional(),
                    insert_line: z.number().int().nonnegative().optional(),
                    new_str: z.string().optional(),
                    old_str: z.string().optional(),
                    path: z.string().min(1),
                    view_range: z.tuple([z.number().int(), z.number().int()]).optional(),
                },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.edit(id, input, signal))
            ),
            tool(
                'browser',
                descriptions.browser,
                { args: argsField, computer: computerField },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.browser(id, input, signal))
            ),
            tool(
                'desktop',
                descriptions.desktop,
                { args: argsField, computer: computerField },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.desktop(id, input, signal))
            ),
            tool('execute', descriptions.execute, { code: z.string().min(1) }, (input, extra) =>
                binding.run(extra, (tools, id, signal) => tools.execute(id, input, signal))
            ),
            tool(
                'process_read',
                descriptions.process_read,
                {
                    afterSeq: z.number().int().nonnegative(),
                    computer: computerField,
                    processId: z.string().min(1),
                },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.processRead(id, input, signal))
            ),
            tool(
                'process_kill',
                descriptions.process_kill,
                { computer: computerField, processId: z.string().min(1) },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.processKill(id, input, signal))
            ),
            tool(
                'subagent',
                descriptions.subagent,
                {
                    description: z.string().trim().min(1).max(120),
                    prompt: z.string().trim().min(1).max(32_000),
                },
                (input, extra) =>
                    binding.run(extra, (tools, id, signal) => tools.subagent(id, input, signal))
            ),
        ],
    });
}

function toolResult(outcome: Pick<ToolOutcome, 'content' | 'isError'>) {
    return {
        content: outcome.content.map((part) =>
            part.type === 'text'
                ? { text: part.text, type: 'text' as const }
                : { data: part.data, mimeType: part.mimeType, type: 'image' as const }
        ),
        ...(outcome.isError ? { isError: true } : {}),
    };
}

const argsField = z.array(z.string().max(32_768)).min(1).max(100);

const computerField = z
    .string()
    .trim()
    .min(computerTargetBounds.minLength)
    .max(computerTargetBounds.maxLength)
    .optional()
    .describe(computerTargetDescription);

const extraSchema = z.looseObject({
    _meta: z.looseObject({ 'claudecode/toolUseId': z.string().min(1).optional() }).optional(),
});

function toolUseIdOf(extra: unknown) {
    return extraSchema.safeParse(extra).data?._meta?.['claudecode/toolUseId'];
}

function signalOf(extra: unknown) {
    const signal =
        typeof extra === 'object' && extra !== null && 'signal' in extra ? extra.signal : null;
    return signal instanceof AbortSignal ? signal : new AbortController().signal;
}
