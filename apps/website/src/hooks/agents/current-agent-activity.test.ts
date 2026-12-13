import { expect, test } from 'bun:test';
import { activity } from './current-agent-activity.fixture.ts';
import {
    applyCurrentAgentActivityEvent,
    formatCurrentAgentActivityLabel,
    mergeCurrentAgentActivityLiveEvent,
    reconcileCurrentAgentActivity,
} from './current-agent-activity.ts';

test('category changes replace the row without changing turn order', () => {
    const oldest = activity();
    const newer = activity({
        agentId: 'agt_two',
        id: 'aev_two',
        runId: 'run_two',
    });
    const categoryChange = activity({
        category: 'editing_files',
        id: 'aev_three',
        position: 2,
    });

    const result = applyCurrentAgentActivityEvent(
        applyCurrentAgentActivityEvent([oldest, newer], categoryChange),
        activity({
            agentId: 'agt_three',
            id: 'aev_four',
            runId: 'run_three',
        })
    );

    expect(result.map((item) => item.agentId)).toEqual(['agt_one', 'agt_two', 'agt_three']);
    expect(result[0]?.category).toBe('editing_files');
});

test('semantic completion falls back to working through Server settlement delivery', () => {
    const active = activity();
    const betweenTools = applyCurrentAgentActivityEvent(
        [active],
        activity({
            category: 'checking_messages',
            id: 'aev_done',
            phase: 'completed',
            position: 2,
            producer: 'computer',
        })
    );

    expect(betweenTools).toEqual([
        activity({
            category: 'working',
            id: 'aev_done',
            phase: 'started',
            position: 2,
            producer: 'computer',
        }),
    ]);

    const afterFailedTool = applyCurrentAgentActivityEvent(
        betweenTools,
        activity({
            category: 'running_command',
            id: 'aev_tool_failed',
            phase: 'failed',
            position: 3,
            producer: 'computer',
        })
    );

    expect(afterFailedTool[0]?.category).toBe('working');

    const settled = applyCurrentAgentActivityEvent(
        afterFailedTool,
        activity({
            category: 'working',
            id: 'aev_settled',
            phase: 'completed',
            position: 4,
            producer: 'server',
        })
    );

    expect(settled).toEqual(afterFailedTool);
    expect(
        applyCurrentAgentActivityEvent(
            afterFailedTool,
            activity({
                category: 'working',
                id: 'aev_failed_turn',
                phase: 'failed',
                position: 4,
                producer: 'server',
            })
        )
    ).toEqual(afterFailedTool);
});

test('a committed Agent message presents finishing activity', () => {
    const committedMessage = activity({
        category: 'sending_message',
        id: 'aev_send_done',
        phase: 'completed',
        position: 2,
        producer: 'server',
    });

    expect(
        applyCurrentAgentActivityEvent(
            [activity({ category: 'sending_message' })],
            committedMessage
        )
    ).toEqual([committedMessage]);
    expect(formatCurrentAgentActivityLabel(committedMessage)).toBe('Finishing up…');
});

test('a late Computer completion preserves finishing activity after a committed message', () => {
    const afterMessage = applyCurrentAgentActivityEvent(
        [activity({ category: 'running_command' })],
        activity({
            category: 'sending_message',
            id: 'aev_send_done',
            phase: 'completed',
            position: 2,
            producer: 'server',
        })
    );
    const afterCommandTail = applyCurrentAgentActivityEvent(
        afterMessage,
        activity({
            category: 'running_command',
            id: 'aev_command_done',
            phase: 'completed',
            position: 3,
            producer: 'computer',
        })
    );

    expect(afterMessage).toEqual([
        activity({
            category: 'sending_message',
            id: 'aev_send_done',
            phase: 'completed',
            position: 2,
            producer: 'server',
        }),
    ]);
    expect(afterCommandTail).toEqual(afterMessage);
});

test('the live overlay keeps finishing activity across trailing completions', () => {
    const snapshot = activity({ category: 'running_command', position: 9 });
    const messageCommitted = activity({
        category: 'sending_message',
        id: 'aev_message',
        phase: 'completed',
        position: 11,
        producer: 'server',
    });
    const trailingCommand = activity({
        category: 'running_command',
        id: 'aev_command_done',
        phase: 'completed',
        position: 12,
        producer: 'computer',
    });
    const committedOverlay = mergeCurrentAgentActivityLiveEvent(undefined, messageCommitted);
    const overlay = mergeCurrentAgentActivityLiveEvent(committedOverlay, trailingCommand);

    expect(overlay.latestPosition).toBe(12);
    expect(reconcileCurrentAgentActivity([snapshot], [overlay])).toEqual([messageCommitted]);
    expect(
        mergeCurrentAgentActivityLiveEvent(
            overlay,
            activity({ category: 'thinking', id: 'aev_stale', position: 10 })
        )
    ).toBe(overlay);
    expect(
        mergeCurrentAgentActivityLiveEvent(
            overlay,
            activity({ category: 'thinking', id: 'aev_new_work', position: 13 })
        ).event.category
    ).toBe('thinking');
});
