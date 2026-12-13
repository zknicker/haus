import { expect, test } from 'bun:test';
import { activity } from './current-agent-activity.fixture.ts';
import {
    applyCurrentAgentActivityEvent,
    filterCurrentAgentActivityByAvailability,
    filterCurrentAgentActivityByLifecycle,
    formatCurrentAgentActivityLabel,
    mergeCurrentAgentActivityLiveEvent,
    projectCurrentAgentActivitySnapshot,
    reconcileCurrentAgentActivity,
} from './current-agent-activity.ts';

test('the live overlay keeps working absolute after a started operation completes', () => {
    const started = mergeCurrentAgentActivityLiveEvent(
        undefined,
        activity({ category: 'running_command', position: 20 })
    );
    const completed = mergeCurrentAgentActivityLiveEvent(
        started,
        activity({
            category: 'running_command',
            id: 'aev_command_done',
            phase: 'completed',
            position: 21,
            producer: 'computer',
        })
    );

    expect(reconcileCurrentAgentActivity([], [completed])).toEqual([
        activity({
            category: 'working',
            id: 'aev_command_done',
            phase: 'started',
            position: 21,
            producer: 'computer',
        }),
    ]);
});

test('turn settlement keeps the row until canonical availability stops working', () => {
    const finishing = activity({
        category: 'sending_message',
        phase: 'completed',
        position: 2,
        producer: 'server',
    });
    const terminal = activity({
        category: 'working',
        phase: 'completed',
        position: 3,
        producer: 'server',
    });
    const terminalOverlay = mergeCurrentAgentActivityLiveEvent(
        mergeCurrentAgentActivityLiveEvent(undefined, finishing),
        terminal
    );
    const projected = reconcileCurrentAgentActivity([finishing], [terminalOverlay]);

    expect(terminalOverlay.event).toEqual(finishing);
    expect(terminalOverlay.latestPosition).toBe(3);
    expect(
        filterCurrentAgentActivityByAvailability(projected, [
            { availability: 'working', id: 'agt_one' },
        ])
    ).toEqual([finishing]);
    expect(
        filterCurrentAgentActivityByAvailability(projected, [
            { availability: 'idle', id: 'agt_one' },
        ])
    ).toEqual([]);
});

test('a newer active lifecycle cannot revive the previous run finishing row', () => {
    const finishing = activity({ category: 'sending_message', phase: 'completed' });

    expect(
        filterCurrentAgentActivityByLifecycle(
            [finishing],
            new Map([
                [
                    'agt_one',
                    {
                        agentId: 'agt_one',
                        chatId: 'cht_one',
                        emittedAt: '2026-08-14T12:00:01.000Z',
                        phase: 'working',
                        runId: 'run_two',
                        serverId: 'srv_one',
                    },
                ],
            ])
        )
    ).toEqual([]);
});

test('reconnect snapshots consume the Server current-activity projection', () => {
    expect(
        projectCurrentAgentActivitySnapshot([
            activity({ category: 'working', id: 'aev_done', position: 2 }),
        ])
    ).toEqual([
        activity({
            category: 'working',
            id: 'aev_done',
            phase: 'started',
            position: 2,
        }),
    ]);
});

test('reconnect snapshots preserve a finishing turn', () => {
    const finishing = activity({
        category: 'sending_message',
        phase: 'completed',
        position: 3,
        producer: 'server',
    });

    expect(projectCurrentAgentActivitySnapshot([finishing])).toEqual([finishing]);
});

test('stale events cannot roll back a newer current category', () => {
    const current = activity({ category: 'editing_files', id: 'aev_two', position: 2 });
    const stale = activity({ id: 'aev_one', position: 1 });

    expect(applyCurrentAgentActivityEvent([current], stale)).toEqual([current]);
});

test('semantic activity labels use the product catalog', () => {
    expect(formatCurrentAgentActivityLabel(activity({ category: 'starting_work' }))).toBe(
        'Starting work…'
    );
    expect(formatCurrentAgentActivityLabel(activity({ category: 'running_command' }))).toBe(
        'Running a command…'
    );
    expect(formatCurrentAgentActivityLabel(activity({ category: 'using_tool' }))).toBe(
        'Using a tool…'
    );
    expect(formatCurrentAgentActivityLabel(activity({ category: 'updating_instructions' }))).toBe(
        'Updating instructions…'
    );
});

test('semantic activity never overrides canonical Agent availability', () => {
    const activities = [activity(), activity({ agentId: 'agt_two', runId: 'run_two' })];

    expect(
        filterCurrentAgentActivityByAvailability(activities, [
            { availability: 'offline', id: 'agt_one' },
            { availability: 'working', id: 'agt_two' },
        ])
    ).toEqual([activities[1]]);
    expect(
        filterCurrentAgentActivityByAvailability(activities, [
            { availability: 'error', id: 'agt_one' },
            { availability: 'stopped', id: 'agt_two' },
        ])
    ).toEqual([]);
});
