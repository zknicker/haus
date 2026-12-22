import { invocationAcceptBoundMs, invocationGraceMs, invocationQueueBoundMs } from '@haus/api';
import type { ComputerConnections } from '../computers/connections.ts';
import type { InvocationClock } from './invocation-clock.ts';
import type { OpenInvocation } from './open-invocations.ts';

export function createInvocationWindows(input: {
    clock: InvocationClock;
    computers: Pick<ComputerConnections, 'hasAttachment'>;
    expire(invocationId: string): Promise<void>;
    open: Map<string, OpenInvocation>;
}) {
    const { clock, computers, open } = input;

    function end(invocationId: string) {
        void input
            .expire(invocationId)
            .catch((error: unknown) => console.error('[haus] invocation window failed', error));
    }

    function awaitStart(invocationId: string, waitedMs = 0) {
        return clock.schedule(() => {
            const invocation = open.get(invocationId);
            const nextMs = waitedMs + invocationAcceptBoundMs;
            if (
                invocation?.accepted &&
                nextMs < invocationQueueBoundMs &&
                computers.hasAttachment(invocation.computerId)
            ) {
                invocation.window = awaitStart(invocationId, nextMs);
                return;
            }
            end(invocationId);
        }, invocationAcceptBoundMs);
    }

    function start(invocationId: string, invocation: OpenInvocation) {
        invocation.window.cancel();
        invocation.accepted = true;
        invocation.started = true;
        invocation.window = clock.schedule(
            () => end(invocationId),
            invocation.command.timeoutMs + invocationGraceMs
        );
    }

    return { awaitStart, start };
}
