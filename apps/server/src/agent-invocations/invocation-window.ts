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

    function fixed(invocationId: string, boundMs: number) {
        return clock.schedule(() => end(invocationId), boundMs);
    }

    function start(invocationId: string, invocation: OpenInvocation) {
        invocation.accepted = true;
        invocation.started = true;
        if (!invocation.followsStart) {
            return;
        }
        invocation.window.cancel();
        invocation.window = fixed(invocationId, invocation.command.timeoutMs + invocationGraceMs);
    }

    return {
        open: (invocationId: string, call: { followsStart: boolean; startBoundMs: number }) =>
            call.followsStart ? awaitStart(invocationId) : fixed(invocationId, call.startBoundMs),
        start,
    };
}
