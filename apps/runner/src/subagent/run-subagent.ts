import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { renderSubagentInstructions } from '@haus/agent-prompt';
import type { AgentReasoningEffort, AgentStartCommand, RunnerModelConnection } from '@haus/api';
import type { RunTools, SubagentToolInput, ToolOutcome } from '../run-context.ts';
import type { RuntimeDriverFactory, RuntimeSession } from '../turn/runtime-driver.ts';
import { subagentTools } from './subagent-tools.ts';

const subagentTimeoutMs = 300_000;
const maxResultChars = 32_000;

export interface SubagentParentInput {
    readonly agentDir: string;
    readonly connection: RunnerModelConnection;
    readonly factory: RuntimeDriverFactory;
    readonly reasoningEffort: AgentReasoningEffort;
    readonly start: Pick<
        AgentStartCommand,
        'agentId' | 'modelId' | 'runId' | 'runtimeId' | 'sessionGeneration'
    >;
    readonly tools: RunTools;
}

export function createSubagentRunner(parent: SubagentParentInput) {
    return async (toolCallId: string, input: SubagentToolInput, signal: AbortSignal) => {
        const safeId = toolCallId.replace(/[^a-zA-Z0-9_-]/gu, '_').slice(0, 48) || 'call';
        const subagentDir = join(parent.agentDir, 'subagents', `${parent.start.runId}-${safeId}`);
        const subagentAgentId = `${parent.start.agentId}:sub:${safeId}`;
        const boundedSignal = AbortSignal.any([signal, AbortSignal.timeout(subagentTimeoutMs)]);
        const driver = parent.factory({
            agentDir: subagentDir,
            agentId: subagentAgentId,
            connection: parent.connection,
            instructions: `${renderSubagentInstructions()}\n`,
            modelId: parent.start.modelId,
            reasoningEffort: parent.reasoningEffort,
            runId: parent.start.runId,
            runtimeId: parent.start.runtimeId,
            sessionGeneration: parent.start.sessionGeneration,
            skillListing: '',
            tools: subagentTools(parent.tools),
        });
        let live: RuntimeSession | null = null;
        try {
            await driver.bootstrapFingerprint(boundedSignal);
            live = await driver.openSession({
                resumeFrom: undefined,
                sessionId: `${subagentAgentId}-${parent.start.runId}`,
                signal: boundedSignal,
            });
            const turn = await live.startTurn({
                prompt: input.prompt,
                signal: boundedSignal,
            });
            const result = await collectSubagentText(turn.events);
            await turn.settle();
            if (result.failure) {
                return failureOutcome(result.failure);
            }
            const text = trimResult(result.text);
            return {
                content: [
                    { text: text || '(Subagent finished with no text output.)', type: 'text' },
                ],
                isError: false,
            } satisfies ToolOutcome;
        } catch (error) {
            if (signal.aborted) {
                return failureOutcome('Subagent stopped because the parent turn was cancelled.');
            }
            if (boundedSignal.aborted) {
                return failureOutcome('Subagent timed out before finishing.');
            }
            return failureOutcome(error instanceof Error ? error.message : String(error));
        } finally {
            await live?.destroy().catch(() => undefined);
            await rm(subagentDir, { force: true, recursive: true }).catch(() => undefined);
        }
    };
}

async function collectSubagentText(
    events: AsyncIterable<{ type: string; id?: string; text?: string; error?: unknown }>
) {
    let text = '';
    let currentId: string | null = null;
    let failure: string | null = null;
    for await (const event of events) {
        if (event.type === 'text-delta' && typeof event.text === 'string') {
            const id = event.id ?? null;
            if (id !== currentId) {
                currentId = id;
                text = '';
            }
            text += event.text;
        } else if (event.type === 'error') {
            failure =
                event.error instanceof Error
                    ? event.error.message
                    : String(event.error ?? 'Subagent failed.');
        }
    }
    return { failure, text: text.trim() };
}

function trimResult(text: string) {
    if (text.length <= maxResultChars) {
        return text;
    }
    return `${text.slice(0, maxResultChars)}\n\n[Truncated subagent output at ${maxResultChars} characters.]`;
}

function failureOutcome(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: true };
    return outcome;
}
