import { describe, expect, test } from 'bun:test';
import {
    reopenedView,
    seenPorts,
    settledTaskPanel,
    taskOverview,
    type TaskPanelState,
    taskPanelState,
    taskPanelTabId,
    taskPanelTabs,
} from './task-panel-model.ts';

const pullRequest = 'https://github.com/acme/web/pull/7';
const beside = { coversChat: false };
const closed = {
    open: false,
    seenPorts: [5173],
    view: taskOverview,
} satisfies TaskPanelState;

describe('the Task panel', () => {
    test('stays closed until the Task runs something', () => {
        expect(taskPanelState(undefined, [], beside)).toEqual({ open: false, view: taskOverview });
    });

    test('opens on an app the person has not seen, and stays closed for one they shut', () => {
        expect(taskPanelState(undefined, [5173], beside)).toEqual({
            open: true,
            view: { port: 5173, tab: 'app' },
        });
        expect(taskPanelState(closed, [5173], beside).open).toBe(false);
        expect(taskPanelState(closed, [5173, 3000], beside)).toEqual({
            open: true,
            view: { port: 3000, tab: 'app' },
        });
    });

    test('waits to be opened where it would cover the chat', () => {
        const covering = { coversChat: true };
        expect(taskPanelState(undefined, [5173], covering).open).toBe(false);
        expect(
            settledTaskPanel({
                ...covering,
                firstReading: true,
                runningPorts: [5173],
                stored: undefined,
            })
        ).toBeNull();
        const app = { port: 5173, tab: 'app' } as const;
        const chosen = { open: true, seenPorts: [5173], view: app };
        expect(taskPanelState(chosen, [5173], covering)).toEqual({ open: true, view: app });
    });

    test('keeps the view the person chose when another app starts', () => {
        const reading = { ...closed, open: true, view: { tab: 'pull-request', url: pullRequest } };
        expect(taskPanelState(reading as TaskPanelState, [3000], beside).view).toEqual({
            tab: 'pull-request',
            url: pullRequest,
        });
    });

    test('stays shut for an app that stops and starts again', () => {
        const seen = { ...closed, seenPorts: seenPorts(closed, []) };
        expect(taskPanelState(seen, [5173], beside).open).toBe(false);
        expect(seenPorts(closed, [5173, 3000])).toEqual([5173, 3000]);
    });

    test('keeps the app it opened on through a restart, but not on a later visit', () => {
        const app = { port: 5173, tab: 'app' } as const;
        const opened = settledTaskPanel({
            ...beside,
            firstReading: true,
            runningPorts: [5173],
            stored: undefined,
        });
        expect(opened).toEqual({ open: true, view: app });
        const stored = { open: true, seenPorts: [5173], view: app };
        expect(
            settledTaskPanel({ ...beside, firstReading: false, runningPorts: [], stored })
        ).toBeNull();
        expect(
            settledTaskPanel({ ...beside, firstReading: true, runningPorts: [5173], stored })
        ).toBeNull();
        expect(
            settledTaskPanel({ ...beside, firstReading: true, runningPorts: [], stored })
        ).toEqual({
            open: false,
            view: taskOverview,
        });
        expect(
            settledTaskPanel({
                ...beside,
                firstReading: false,
                runningPorts: [5173],
                stored: closed,
            })
        ).toBeNull();
    });

    test('reopens on Overview when its app has stopped', () => {
        expect(reopenedView({ port: 5173, tab: 'app' }, [])).toBe(taskOverview);
        expect(reopenedView({ port: 5173, tab: 'app' }, [5173])).toEqual({
            port: 5173,
            tab: 'app',
        });
    });

    test('lists Overview, the running apps, a stopped app still in view, then pull requests', () => {
        const tabs = taskPanelTabs({
            pullRequestUrls: [pullRequest],
            runningPorts: [3000],
            view: { port: 5173, tab: 'app' },
        });
        expect(tabs.map(taskPanelTabId)).toEqual([
            'overview',
            'app:3000',
            'app:5173',
            `pull-request:${pullRequest}`,
        ]);
    });
});
