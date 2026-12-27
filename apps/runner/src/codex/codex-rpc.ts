import * as z from 'zod';
import type { ToolOutcome } from '../run-context.ts';
import { type CodexToolCall, failed } from './codex-tools.ts';

const messageSchema = z.object({
    error: z.object({ code: z.number(), message: z.string() }).optional(),
    id: z.union([z.number(), z.string()]).optional(),
    method: z.string().optional(),
    params: z.unknown().optional(),
    result: z.unknown().optional(),
});

const threadParams = z.looseObject({ threadId: z.string() });

export interface CodexThreadHandlers {
    call(call: CodexToolCall): Promise<ToolOutcome>;
    notification(method: string, params: unknown): void;
}

export class CodexRpcError extends Error {
    constructor(
        readonly code: number,
        message: string
    ) {
        super(message);
        this.name = 'CodexRpcError';
    }
}

const stoppedText = 'The agent stopped unexpectedly.';

export type CodexRpc = ReturnType<typeof startCodexRpc>;

export function startCodexRpc(input: {
    command: readonly string[];
    cwd: string;
    env: Record<string, string>;
    log: (line: string) => void;
}) {
    const child = Bun.spawn([...input.command], {
        cwd: input.cwd,
        env: input.env,
        stderr: 'pipe',
        stdin: 'pipe',
        stdout: 'pipe',
    });
    const waiting = new Map<number, ReturnType<typeof Promise.withResolvers<unknown>>>();
    const served = new Map<string, () => Promise<unknown>>();
    const observed = new Map<string, (params: unknown) => void>();
    const threads = new Map<string, CodexThreadHandlers>();
    const awaited = new Map<string, (params: unknown) => void>();
    let nextId = 0;
    let alive = true;
    let closing = false;

    const send = (message: object) => {
        child.stdin.write(`${wellFormedJson(message)}\n`);
        child.stdin.flush();
    };

    const threadOf = (params: unknown) => {
        const { data } = threadParams.safeParse(params);
        return data ? threads.get(data.threadId) : undefined;
    };

    const answer = async (id: number | string, method: string) => {
        try {
            const result = served.get(method)?.();
            if (!result) {
                throw new Error(`Haus does not answer ${method} here.`);
            }
            send({ id, result: await result });
        } catch (error) {
            send({
                error: {
                    code: -32_000,
                    message: error instanceof Error ? error.message : 'Failed.',
                },
                id,
            });
        }
    };

    const receive = (line: string) => {
        const { error, id, method, params, result } = messageSchema.parse(JSON.parse(line));
        if (method !== undefined) {
            if (id === undefined) {
                awaited.get(method)?.(params);
                observed.get(method)?.(params);
                threadOf(params)?.notification(method, params);
            } else {
                void answer(id, method);
            }
            return;
        }
        const pending = typeof id === 'number' ? waiting.get(id) : undefined;
        if (typeof id !== 'number' || !pending) {
            return;
        }
        waiting.delete(id);
        if (error) {
            pending.reject(new CodexRpcError(error.code, error.message));
        } else {
            pending.resolve(result);
        }
    };

    readLines(child.stdout, receive).catch((error: unknown) => {
        input.log(`Haus could not read a Codex message: ${String(error).slice(0, 400)}`);
        child.kill('SIGKILL');
    });
    void readLines(child.stderr, (line) => {
        if (/\b(?:ERROR|panicked)\b/u.test(line)) {
            input.log(`Codex: ${line.slice(0, 400)}`);
        }
    });
    const exited = child.exited.then((code) => {
        alive = false;
        if (!closing) {
            input.log(`The Codex app-server exited with code ${code}.`);
        }
        const error = new Error(stoppedText);
        for (const pending of waiting.values()) {
            pending.reject(error);
        }
        waiting.clear();
        awaited.clear();
        return error;
    });

    const close = async () => {
        closing = true;
        child.kill('SIGKILL');
        await exited;
    };

    return {
        get alive() {
            return alive;
        },
        callTool(threadId: string, call: CodexToolCall) {
            return (
                threads.get(threadId)?.call(call) ??
                Promise.resolve(failed('No Haus run is active for this tool call.'))
            );
        },
        close,
        exited,
        listen(threadId: string, handlers: CodexThreadHandlers) {
            threads.set(threadId, handlers);
            return () => {
                if (threads.get(threadId) === handlers) {
                    threads.delete(threadId);
                }
            };
        },
        notified(method: string) {
            const arrival = new Promise<unknown>((resolve) => {
                awaited.set(method, (params) => {
                    awaited.delete(method);
                    resolve(params);
                });
            });
            return Promise.race([
                arrival,
                exited.then((error) => {
                    throw error;
                }),
            ]);
        },
        notify(method: string) {
            send({ method });
        },
        observe(method: string, handler: (params: unknown) => void) {
            observed.set(method, handler);
        },
        async opening<Opened>(signal: AbortSignal | undefined, open: () => Promise<Opened>) {
            signal?.throwIfAborted();
            signal?.addEventListener('abort', close);
            try {
                return await Promise.race([
                    open(),
                    exited.then((error) => {
                        throw error;
                    }),
                ]);
            } finally {
                signal?.removeEventListener('abort', close);
            }
        },
        pid: child.pid,
        request(method: string, params: object) {
            if (!alive) {
                return Promise.reject(new Error(stoppedText));
            }
            nextId += 1;
            const pending = Promise.withResolvers<unknown>();
            waiting.set(nextId, pending);
            send({ id: nextId, method, params });
            return pending.promise;
        },
        serve(method: string, handler: () => Promise<unknown>) {
            served.set(method, handler);
        },
    };
}

export function wellFormedJson(message: object) {
    return JSON.stringify(message, (_key, value: unknown) =>
        typeof value === 'string' ? value.toWellFormed() : value
    );
}

export async function readLines(stream: ReadableStream<Uint8Array>, line: (text: string) => void) {
    const decoder = new TextDecoder();
    let rest = '';
    for await (const chunk of stream) {
        rest += decoder.decode(chunk, { stream: true });
        const lines = rest.split('\n');
        rest = lines.pop() ?? '';
        for (const text of lines) {
            if (text) {
                line(text);
            }
        }
    }
}
