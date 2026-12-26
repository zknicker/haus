import { type RunnerToolDescriptions, runnerToolDescriptions } from '@haus/agent-prompt';
import * as z from 'zod';
import {
    type CodexToolCall,
    codexTool,
    codexToolSpecs,
    computer,
    type McpToolSpecs,
    runCodexTool,
} from '../codex/codex-tools.ts';
import type { RunTools } from '../run-context.ts';

const replaced = new Set(['apply_patch', 'shell']);

const ownTools = {
    bash: codexTool(
        z.object({
            background: z.boolean().optional(),
            command: z.string().min(1),
            computer,
            timeout: z
                .int()
                .min(1)
                .max(600_000)
                .describe('Milliseconds, at most 600000.')
                .optional(),
        }),
        (tools, callId, args, signal) => tools.bash(callId, args, signal)
    ),
    str_replace_based_edit_tool: codexTool(
        z.object({
            command: z.enum(['view', 'create', 'str_replace', 'insert']),
            computer,
            file_text: z.string().optional(),
            insert_line: z.int().min(0).optional(),
            new_str: z.string().optional(),
            old_str: z.string().optional(),
            path: z.string().min(1),
            view_range: z.array(z.int()).min(2).max(2).optional(),
        }),
        (tools, callId, { view_range: range, ...args }, signal) =>
            tools.edit(
                callId,
                { ...args, ...(range ? { view_range: [range[0] ?? 1, range[1] ?? -1] } : {}) },
                signal
            )
    ),
};

export function antigravityToolSpecs(
    descriptions: RunnerToolDescriptions = runnerToolDescriptions
) {
    const own = Object.entries(ownTools).map(([name, { inputSchema }]) => ({
        description: descriptions[name as keyof typeof ownTools],
        inputSchema,
        name,
    }));
    const shared = codexToolSpecs(descriptions).filter(({ name }) => !replaced.has(name));
    const specs: McpToolSpecs = [...own, ...shared];
    return specs;
}

export function runAntigravityTool(tools: RunTools, call: CodexToolCall) {
    if (Object.hasOwn(ownTools, call.name)) {
        const tool = ownTools[call.name as keyof typeof ownTools];
        return tool.execute(tools, call.callId, call.args, call.signal);
    }
    return runCodexTool(tools, call);
}
