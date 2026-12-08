import { afterEach, expect, test } from 'bun:test';
import { startAttachmentHeartbeat } from './attachment-heartbeat.ts';
import { type DaemonRuntime, makeDaemonRuntime } from './daemon-runtime.ts';

const runtimes: DaemonRuntime[] = [];

afterEach(async () => {
    await Promise.all(runtimes.splice(0).map((runtime) => runtime.dispose()));
});

test('the Effect-owned heartbeat stops emitting after disposal', async () => {
    const runtime = makeDaemonRuntime();
    runtimes.push(runtime);
    const target = fixture();
    const heartbeat = startAttachmentHeartbeat({
        configuration: { intervalMs: 5, timeoutMs: 1000, type: 'heartbeat-configuration' },
        runtime,
        socket: target.socket,
    });
    await target.sentFrames(2);
    heartbeat.dispose();
    const settledCount = target.sent.length;

    const witness = fixture();
    const witnessHeartbeat = startAttachmentHeartbeat({
        configuration: { intervalMs: 5, timeoutMs: 1000, type: 'heartbeat-configuration' },
        runtime,
        socket: witness.socket,
    });
    await witness.sentFrames(3);
    witnessHeartbeat.dispose();

    expect(target.sent).toHaveLength(settledCount);
    expect(target.terminated).toBe(0);
});

test('a missing acknowledgement terminates the socket at the deadline', async () => {
    const runtime = makeDaemonRuntime();
    runtimes.push(runtime);
    const target = fixture();
    startAttachmentHeartbeat({
        configuration: { intervalMs: 5, timeoutMs: 20, type: 'heartbeat-configuration' },
        runtime,
        socket: target.socket,
    });
    await target.termination;
    expect(target.terminated).toBe(1);
});

function fixture() {
    const sent: string[] = [];
    const waiters: { count: number; resolve: () => void }[] = [];
    let terminated = 0;
    const { promise: termination, resolve: terminatedSignal } = Promise.withResolvers<void>();
    const socket = {
        readyState: WebSocket.OPEN,
        send: (frame: string) => {
            sent.push(frame);
            for (const waiter of waiters.filter(({ count }) => sent.length >= count)) {
                waiter.resolve();
            }
        },
        terminate: () => {
            terminated += 1;
            terminatedSignal();
        },
    } as unknown as WebSocket;
    return {
        sent,
        sentFrames: (count: number) =>
            new Promise<void>((resolve) => {
                if (sent.length >= count) {
                    resolve();
                    return;
                }
                waiters.push({ count, resolve });
            }),
        socket,
        get terminated() {
            return terminated;
        },
        termination,
    };
}
