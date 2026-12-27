import { expect, test } from 'bun:test';
import { renderWithTrpc } from '../../../test-support/trpc-test-provider.tsx';
import { at } from './run-steps.fixture.ts';
import { TaskWorkStretchRow } from './task-work-stretch.tsx';
import { wholeRun } from './work-window.ts';

test('a failed run keeps its place and shows no reason until its journal is read', () => {
    const markup = renderWithTrpc(
        <TaskWorkStretchRow
            agentId="agt_task"
            className="row"
            outline={{
                durationMs: 4000,
                runId: 'run_1',
                startedAt: at(0),
                status: 'failed',
                steps: [],
            }}
            run={{
                endedAt: at(4),
                failureKind: 'transport',
                runId: 'run_1',
                startedAt: at(0),
                status: 'failed',
            }}
            serverId="srv_1"
            span={wholeRun}
            task={{ computerId: null, id: 'tsk_1', model: null }}
        />
    );
    expect(markup).toContain('<div class="row invisible" data-task-run-failure="run_1">');
});
