import { z } from 'zod';

type Send = (method: string, params?: Record<string, unknown>) => Promise<unknown>;
const reply = z.object({ id: z.number(), result: z.unknown() });

export async function withPage<T>(
    port: number,
    target: string,
    signal: AbortSignal,
    run: (send: Send) => Promise<T>
) {
    signal.throwIfAborted();
    const socket = new WebSocket(`ws://127.0.0.1:${port}/devtools/page/${target}`);
    const failure = new Error('The sign-in tab disconnected.');
    let id = 0;
    const stop = () => socket.close();
    signal.addEventListener('abort', stop, { once: true });
    try {
        await new Promise<void>((resolve, reject) => {
            socket.onopen = () => resolve();
            socket.onclose = socket.onerror = () => reject(failure);
        });
        return await run((method, params) => {
            signal.throwIfAborted();
            if (socket.readyState !== WebSocket.OPEN) {
                throw failure;
            }
            return new Promise((resolve, reject) => {
                socket.onclose = socket.onerror = () => reject(failure);
                socket.onmessage = (event) => {
                    if (typeof event.data !== 'string') {
                        return;
                    }
                    try {
                        const message = reply.safeParse(JSON.parse(event.data));
                        if (message.success && message.data.id === id) {
                            if (message.data.result === undefined) {
                                reject(failure);
                            } else {
                                resolve(message.data.result);
                            }
                        }
                    } catch {
                        reject(failure);
                    }
                };
                socket.send(JSON.stringify({ id: ++id, method, params }));
            });
        });
    } finally {
        signal.removeEventListener('abort', stop);
        socket.close();
    }
}
