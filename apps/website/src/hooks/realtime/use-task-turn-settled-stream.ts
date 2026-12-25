import type { TaskTurnSettledEvent } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useSubscriptionRestart } from './use-subscription-restart.ts';

export function useTaskTurnSettledStream(
    serverId: string,
    onEvent: (event: TaskTurnSettledEvent) => void
) {
    const stream = useSubscriptionRestart('task.onTurnSettled', serverId);

    const { reset } = hausTrpc.task.onTurnSettled.useSubscription(
        { serverId },
        {
            enabled: stream.open,
            onComplete: () => stream.completed(reset),
            onData: onEvent,
            onError: (error) => stream.failed(error, reset),
            onStarted: stream.started,
        }
    );
}
