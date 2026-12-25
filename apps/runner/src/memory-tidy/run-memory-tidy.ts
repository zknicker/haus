import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { renderMemoryTidyPrompt } from '@haus/agent-prompt';
import type { MemoryTidyAttention } from '@haus/api';
import { createRunThoughts } from '../thoughts/run-thoughts.ts';
import { turnKnownSecrets } from '../thoughts/thought-redaction.ts';
import { observeTurn } from '../turn/observe-turn.ts';
import { type RunTurnInput, type RunTurnResult, settleWithin } from '../turn/run-turn.ts';
import { harnessFor, type RuntimeSession } from '../turn/runtime-driver.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { TurnStalledError } from '../turn/turn-failure.ts';
import { composeMemoryTidyInput, readMemoryTidyContext } from './memory-tidy-context.ts';
import { memoryTidyTools } from './memory-tidy-tools.ts';

const summaryMaxLength = 300;

export async function runMemoryTidy(input: RunTurnInput, attention: MemoryTidyAttention) {
    const { start } = input;
    const context = await readMemoryTidyContext(input.authority);
    const tidyDir = join(input.agentDir, 'memory-tidy', start.runId);
    const driver = input.factory({
        agentDir: tidyDir,
        agentId: start.agentId,
        connection: input.connection,
        harness: harnessFor({
            modelId: start.modelId,
            policy: null,
            provider: input.connection.provider,
        }),
        instructions: `${renderMemoryTidyPrompt({ handle: context.handle })}\n`,
        modelId: start.modelId,
        reasoningEffort: input.reasoningEffort,
        runId: start.runId,
        sessionGeneration: start.sessionGeneration,
        skillListing: '',
        tools: memoryTidyTools(input.tools, context.handle),
    });
    await driver.bootstrapFingerprint(input.signal);
    input.timings.mark('harnessReadyMs');
    let live: RuntimeSession | null = null;
    try {
        live = await driver.openSession({
            resumeFrom: undefined,
            sessionId: `${start.agentId}-tidy-${start.runId}`,
            signal: input.signal,
        });
        return await tidyTurn(input, live, composeMemoryTidyInput(context, attention));
    } finally {
        await live?.destroy();
        await rm(tidyDir, { force: true, recursive: true });
    }
}

const tidyNoProgress = { checkEveryMs: 60_000, deadlineMs: 15 * 60_000 };

async function tidyTurn(input: RunTurnInput, live: RuntimeSession, prompt: string) {
    const { start } = input;
    const noProgress = new AbortController();
    const turn = await live.startTurn({
        prompt,
        signal: AbortSignal.any([input.signal, noProgress.signal]),
    });
    input.activity.start('thinking', 'thinking');
    const thoughts = createRunThoughts({
        agentId: start.agentId,
        knownSecrets: turnKnownSecrets(
            input.authority.runCredential,
            input.connection.credential,
            process.env
        ),
        runId: start.runId,
        send: (frame) => input.link.send(frame),
    });
    const reply = lastReply();
    const observation = await observeTurn(
        reply.watch(input.timings.observe(input.journal.journaled(turn.events))),
        {
            activity: input.activity,
            gate: { toolCallSettled: () => undefined, toolCallStarted: () => undefined },
            noProgress: { ...tidyNoProgress, onNoProgress: () => noProgress.abort() },
            thoughts,
        }
    );
    thoughts.close();
    const stalled = noProgress.signal.aborted && !input.signal.aborted;
    const settled = await settleWithin(turn, observation.aborted || stalled);
    if (!settled || observation.failure || stalled) {
        input.activity.finish('thinking', 'failed');
        const failed: RunTurnResult = {
            failure: observation.failure ?? new TurnStalledError(),
            status: 'failed',
            tokenUsage: observation.tokenUsage,
        };
        return failed;
    }
    const status = observation.aborted ? 'interrupted' : 'completed';
    const summary = reply.summary();
    const finished: RunTurnResult = {
        failure: null,
        status,
        tokenUsage: observation.tokenUsage,
        ...(status === 'completed' && summary ? { summary } : {}),
    };
    input.activity.finish('thinking', status);
    return finished;
}

export function lastReply() {
    let text = '';
    let current: string | null = null;
    return {
        summary() {
            const line = text.trim().split('\n').at(-1)?.trim() ?? '';
            return line.length > summaryMaxLength
                ? `${line.slice(0, summaryMaxLength - 1)}…`
                : line;
        },
        async *watch(events: AsyncIterable<TurnEvent>) {
            for await (const event of events) {
                if (event.type === 'text-delta') {
                    if (event.id !== current) {
                        current = event.id;
                        text = '';
                    }
                    text += event.text;
                }
                yield event;
            }
        },
    };
}
