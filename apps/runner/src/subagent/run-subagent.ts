import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { renderSubagentInstructions } from '@haus/agent-prompt';
import type {
    AgentReasoningEffort,
    AgentStartCommand,
    RunnerModelConnection,
    RunnerSessionPolicy,
} from '@haus/api';
import type { RunTools, SubagentToolInput, ToolOutcome } from '../run-context.ts';
import type { HarnessId, RuntimeDriverFactory, RuntimeSession } from '../turn/runtime-driver.ts';
import { isFatalTurnEvent, type TurnEvent } from '../turn/turn-event.ts';
import { subagentTools } from './subagent-tools.ts';

export interface SubagentParentInput {
    readonly agentDir: string;
    readonly connection: RunnerModelConnection;
    readonly factory: RuntimeDriverFactory;
    readonly harness: HarnessId;
    readonly kind: RunnerSessionPolicy['kind'];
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
        const driver = parent.factory({
            agentDir: subagentDir,
            agentId: subagentAgentId,
            connection: parent.connection,
            harness: parent.harness,
            instructions: `${renderSubagentInstructions()}\n`,
            modelId: parent.start.modelId,
            parent: { agentId: parent.start.agentId, kind: parent.kind },
            reasoningEffort: parent.reasoningEffort,
            runId: parent.start.runId,
            runtimeId: parent.start.runtimeId,
            sessionGeneration: parent.start.sessionGeneration,
            skillListing: '',
            tools: subagentTools(parent.tools),
        });
        let live: RuntimeSession | null = null;
        try {
            await driver.bootstrapFingerprint(signal);
            live = await driver.openSession({
                resumeFrom: undefined,
                sessionId: `${subagentAgentId}-${parent.start.runId}`,
                signal,
            });
            const turn = await live.startTurn({
                prompt: input.prompt,
                signal,
            });
            const result = await collectSubagentText(turn.events);
            await turn.settle();
            if (result.failure) {
                return failureOutcome(result.failure);
            }
            return {
                content: [
                    {
                        text: result.text || '(Subagent finished with no text output.)',
                        type: 'text',
                    },
                ],
                isError: false,
            } satisfies ToolOutcome;
        } catch (error) {
            if (signal.aborted) {
                return failureOutcome('Subagent stopped because the parent turn was cancelled.');
            }
            return failureOutcome(error instanceof Error ? error.message : String(error));
        } finally {
            await live?.destroy().catch(() => undefined);
            await rm(subagentDir, { force: true, recursive: true }).catch(() => undefined);
        }
    };
}

async function collectSubagentText(events: AsyncIterable<TurnEvent>) {
    let text = '';
    let currentId: string | null = null;
    let failure: string | null = null;
    for await (const event of events) {
        if (event.type === 'text-delta') {
            if (event.id !== currentId) {
                currentId = event.id;
                text = '';
            }
            text += event.text;
        } else if (event.type === 'error') {
            failure =
                event.error instanceof Error
                    ? event.error.message
                    : String(event.error ?? 'Subagent failed.');
        } else if (event.type === 'session-failure' && isFatalTurnEvent(event)) {
            failure = event.title;
        }
    }
    return { failure, text: text.trim() };
}

function failureOutcome(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: true };
    return outcome;
}
