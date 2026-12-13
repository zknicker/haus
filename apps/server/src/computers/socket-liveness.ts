import { WebSocket } from 'ws';

export interface ComputerSocketLivenessTiming {
    intervalMs: number;
    probeTimeoutMs: number;
    timeoutMs: number;
}

export const defaultComputerSocketLiveness: ComputerSocketLivenessTiming = {
    intervalMs: 10_000,
    probeTimeoutMs: 3000,
    timeoutMs: 30_000,
};

export interface ComputerSocketLiveness {
    probe(timeoutMs: number): Promise<boolean>;
    stop(): void;
}

export function watchComputerSocketLiveness(
    socket: WebSocket,
    timing: ComputerSocketLivenessTiming,
    onTimeout: () => void
) {
    let lastSeenAt = Date.now();
    let pendingProbe: Promise<boolean> | null = null;
    let answerProbe: ((alive: boolean) => void) | null = null;
    const seen = () => {
        lastSeenAt = Date.now();
        answerProbe?.(true);
    };
    socket.on('pong', seen);
    socket.on('message', seen);
    const interval = setInterval(() => {
        if (Date.now() - lastSeenAt >= timing.timeoutMs) {
            clearInterval(interval);
            onTimeout();
            return;
        }
        if (socket.readyState === WebSocket.OPEN) {
            socket.ping();
        }
    }, timing.intervalMs);
    interval.unref();

    const probe = (timeoutMs: number) => {
        if (socket.readyState !== WebSocket.OPEN) {
            return Promise.resolve(false);
        }
        if (pendingProbe) {
            return pendingProbe;
        }
        pendingProbe = new Promise<boolean>((resolve) => {
            const deadline = setTimeout(() => {
                settle(false);
                onTimeout();
            }, timeoutMs);
            const settle = (alive: boolean) => {
                clearTimeout(deadline);
                answerProbe = null;
                pendingProbe = null;
                resolve(alive);
            };
            answerProbe = settle;
            socket.ping();
        });
        return pendingProbe;
    };

    return {
        probe,
        stop: () => {
            clearInterval(interval);
            answerProbe?.(false);
        },
    } satisfies ComputerSocketLiveness;
}
