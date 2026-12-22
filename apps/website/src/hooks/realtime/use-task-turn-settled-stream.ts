import type { TaskTurnSettledEvent } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useTaskTurnSettledStream(
    serverId: string,
    onEvent: (event: TaskTurnSettledEvent) => void
) {
    const latestOnEvent = React.useRef(onEvent);
    React.useLayoutEffect(() => {
        latestOnEvent.current = onEvent;
    });
    const stream = useSubscriptionRestart('task.onTurnSettled', serverId);

    const { reset } = hausTrpc.task.onTurnSettled.useSubscription(
        { serverId },
        {
            enabled: stream.open,
            onComplete: () => stream.completed(reset),
            onData: (event) => latestOnEvent.current(event),
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}
