import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AgentExecutionOutlinesInput, AgentTurn } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../../test-support/realtime-stream-harness.tsx';
import { installTranscriptBrowserStubs } from '../../../test-support/transcript-render-harness.tsx';
import { createCallHarness, type RecordedCall } from '../../../test-support/trpc-call-harness.tsx';
import { TaskRunTranscriptProvider, TaskTrailingRuns } from './task-run-leads.tsx';
import { useTaskRunTranscript } from './use-task-run-transcript.ts';

installRealtimeTestDom();
let restoreStubs: () => void = () => undefined;
beforeAll(() => {
    restoreStubs = installTranscriptBrowserStubs();
});
afterAll(() => restoreStubs());

const agentId = 'agt_task';
const serverId = 'srv_1';
const runIds = ['run_1', 'run_2', 'run_3', 'run_4'];

test('opening a Task reads its settled runs in one outlines batch and no journals', async () => {
    const outlinesAnswered = Promise.withResolvers<void>();
    const harness = createCallHarness((call) => answer(call, outlinesAnswered.resolve));
    harness.queryClient.setQueryData(
        getQueryKey(hausTrpc.agent.turns, { agentId, limit: 50, serverId }, 'query'),
        runIds.map(turn).reverse()
    );
    const mounted = await harness.mount(<Probe />);
    await harness.act(() => outlinesAnswered.promise);
    await harness.act(() => Promise.resolve());

    expect(harness.calls.map((call) => call.path)).toEqual(['agent.executionOutlines']);
    expect(harness.calls[0]?.input as AgentExecutionOutlinesInput).toMatchObject({ runIds });
    expect(seen.transcript?.placement.trailing.length).toBe(runIds.length);
    expect(seen.transcript?.outlines.size).toBe(runIds.length);
    expect(seen.isPending).toBe(false);
    expect(drawnBeforeOutlines).toBe(false);
    await mounted.unmount();
});

let drawnBeforeOutlines = false;

const seen: Partial<ReturnType<typeof useTaskRunTranscript>> = {};

function Probe() {
    const reading = useTaskRunTranscript({
        activeRunId: null,
        agentId,
        computerId: null,
        hasOlderHistory: false,
        isLoadingMessages: false,
        messages: [],
        model: null,
        serverId,
        taskId: 'tsk_1',
    });
    const { transcript } = reading;
    Object.assign(seen, reading);
    drawnBeforeOutlines ||= !reading.isPending && transcript?.outlines.size === 0;
    return (
        <TaskRunTranscriptProvider value={transcript}>
            <TaskTrailingRuns />
        </TaskRunTranscriptProvider>
    );
}

function answer(call: RecordedCall, answered: () => void) {
    if (call.path !== 'agent.executionOutlines') {
        return null;
    }
    answered();
    return {
        outlines: (call.input as AgentExecutionOutlinesInput).runIds.map((runId) => ({
            outline: {
                durationMs: 4000,
                runId,
                startedAt: '2026-12-01T10:00:00.000Z',
                status: 'completed',
                steps: [
                    {
                        depth: 0,
                        id: `${runId}-step`,
                        kind: 'tool',
                        label: 'Ran bun test',
                        startOffsetMs: 0,
                        status: 'completed',
                        toolKind: 'shell',
                    },
                ],
            },
            runId,
            status: 'available',
        })),
    };
}

function turn(runId: string, index: number) {
    const settled: AgentTurn = {
        activity: { operations: [] },
        agentId,
        endedAt: `2026-12-01T10:0${index}:30.000Z`,
        failureKind: null,
        messageCount: 0,
        outputProduced: false,
        runId,
        startedAt: `2026-12-01T10:0${index}:00.000Z`,
        status: 'completed',
        summary: null,
        totalTokens: null,
        trigger: null,
    };
    return settled;
}
