import type { LiveInput, LiveEvent, LiveSize } from '@haus/api';
export interface ScreenSource {
    input(event: LiveInput): void;
    resize?(size: LiveSize): void;
    restore?(): void;
    valid(): boolean;
}
export interface ScreenHost {
    signal: AbortSignal;
    frame(value: Extract<LiveEvent, { kind: 'frame' }>): void;
    fail(reason: string): void;
}
export function screenSocket(socket: WebSocket, signal: AbortSignal) {
    signal.throwIfAborted();
    return new Promise<WebSocket>((resolve, reject) => {
        const abort = () => {
            socket.close();
            reject(new Error('Session ended.'));
        };
        signal.addEventListener('abort', abort, { once: true });
        socket.onopen = () => resolve(socket);
        socket.onerror = () => reject(new Error('Screen unavailable.'));
        socket.addEventListener(
            'close',
            () => {
                signal.removeEventListener('abort', abort);
                reject(new Error('Connection closed.'));
            },
            { once: true }
        );
    });
}

export function coordinate(ratio: number, size: number) {
    return Math.max(0, Math.min(size - 1, Math.floor(ratio * size)));
}
