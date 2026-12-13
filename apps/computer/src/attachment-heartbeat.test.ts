import { afterEach, expect, test } from 'bun:test';
import { startAttachmentHeartbeat } from './attachment-heartbeat.ts';
import { type DaemonRuntime, makeDaemonRuntime } from './daemon-runtime.ts';

const runtimes: DaemonRuntime[] = [];

afterEach(async () => {
    await Promise.all(runtimes.splice(0).map((runtime) => runtime.dispose()));
});

function fixture(frameTarget = 2) {
    const sent: string[] = [];
    let terminated = 0;
    const frames = Promise.withResolvers<void>();
    const termination = Promise.withResolvers<void>();
    const socket = {
        readyState: WebSocket.OPEN,
        send: (frame: string) => {
            sent.push(frame);
            if (sent.length === frameTarget) {
                frames.resolve();
            }
        },
        terminate: () => {
            terminated += 1;
            termination.resolve();
        },
    } as unknown as WebSocket;
    return {
        get terminated() {
            return terminated;
        },
        frames: frames.promise,
        sent,
        termination: termination.promise,
        socket,
    };
}

test('the Effect-owned heartbeat stops emitting after disposal', async () => {
    const runtime = makeDaemonRuntime();
    runtimes.push(runtime);
    const target = fixture();
    const heartbeat = startAttachmentHeartbeat({
        configuration: { intervalMs: 5, timeoutMs: 1000, type: 'heartbeat-configuration' },
        runtime,
        socket: target.socket,
    });
    await target.frames;
    expect(target.sent.length).toBeGreaterThan(1);
    heartbeat.dispose();
    const settledCount = target.sent.length;
    const witness = fixture(3);
    const active = startAttachmentHeartbeat({
        configuration: { intervalMs: 5, timeoutMs: 1000, type: 'heartbeat-configuration' },
        runtime,
        socket: witness.socket,
    });
    await witness.frames;
    active.dispose();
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
