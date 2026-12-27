import type { TaskDetail } from '@haus/api';
import * as React from 'react';
import { useDevServers } from '../../../hooks/dev-servers/use-dev-servers.ts';
import { useViewportBelow } from '../../../hooks/use-viewport-below.ts';
import { agentPanelKey } from '../agent-panel-model.ts';
import { setLiveOpen, setBrowserOpen } from '../live/live-state.ts';
import { createPanelStore } from '../panel-store.ts';
import { panelTakesOverBelow } from '../panel-widths.ts';
import {
    reopenedView,
    seenPorts,
    settledTaskPanel,
    type TaskPanelState,
    type TaskPanelView,
    taskPanelState,
    taskPanelStateSchema,
} from './task-panel-model.ts';

const panels = createPanelStore<TaskPanelState>('haus.taskPanel.v1', taskPanelStateSchema);

export type TaskPanelTask = Pick<TaskDetail, 'id' | 'serverId' | 'shortId'>;

export function useTaskPanel({ id: taskId, serverId, shortId }: TaskPanelTask) {
    const key = agentPanelKey({ kind: 'task', shortId });
    const servers = useDevServers({ serverId, taskId });
    const runningPorts = servers?.canOpen ? servers.ports : noPorts;
    const stored = panels.useState(key);
    const state = taskPanelState(stored, runningPorts, {
        coversChat: useViewportBelow(panelTakesOverBelow),
    });
    const write = (open: boolean, view: TaskPanelView) => {
        setBrowserOpen(key, false);
        setLiveOpen(key, false);
        panels.write(key, { open, seenPorts: seenPorts(stored, runningPorts), view });
    };
    return {
        ...state,
        key,
        runningPorts,
        show: (view: TaskPanelView) => write(true, view),
        toggle: () =>
            write(!state.open, state.open ? state.view : reopenedView(state.view, runningPorts)),
    };
}

export function useSettleTaskPanel({ id: taskId, serverId, shortId }: TaskPanelTask) {
    const key = agentPanelKey({ kind: 'task', shortId });
    const servers = useDevServers({ serverId, taskId });
    const stored = panels.useState(key);
    const coversChat = useViewportBelow(panelTakesOverBelow);
    const settledKey = React.useRef<string | null>(null);
    React.useLayoutEffect(() => {
        if (!servers) {
            return;
        }
        const runningPorts = servers.canOpen ? servers.ports : noPorts;
        const firstReading = settledKey.current !== key;
        settledKey.current = key;
        const settled = settledTaskPanel({ coversChat, firstReading, runningPorts, stored });
        if (settled) {
            panels.write(key, { ...settled, seenPorts: seenPorts(stored, runningPorts) });
        }
    }, [coversChat, key, servers, stored]);
}

const noPorts: readonly number[] = [];
