import * as z from 'zod';
import { readLines, wellFormedJson } from '../codex/codex-rpc.ts';
import { type CodexToolCall, failed } from '../codex/codex-tools.ts';
import type { ToolOutcome } from '../run-context.ts';

const messageSchema = z.object({
    error: z.object({ code: z.number(), message: z.string() }).optional(),
    id: z.union([z.number(), z.string()]).optional(),
    method: z.string().optional(),
    params: z.unknown().optional(),
    result: z.unknown().optional(),
});

const updateParams = z.object({
    sessionId: z.string(),
    update: z.looseObject({ sessionUpdate: z.string() }),
});

const permissionParams = z.object({
    options: z.array(z.object({ kind: z.string(), optionId: z.string() })),
    sessionId: z.string(),
    toolCall: z.object({ name: z.string(), toolCallId: z.string() }),
});

const methodNotFound = -32_601;
const stoppedText = 'The agent stopped unexpectedly.';

export type AcpUpdate = z.infer<typeof updateParams>['update'];
export type AcpClient = ReturnType<typeof startAcpClient>;

export interface AcpSessionHandlers {
    allows(toolName: string, toolCallId: string): boolean;
    call(call: CodexToolCall): Promise<ToolOutcome>;
    update(update: AcpUpdate): void;
}

export class AcpError extends Error {
    constructor(
        readonly code: number,
        message: string
    ) {
        super(message);
        this.name = 'AcpError';
    }
}

export function startAcpClient(input: {
    command: readonly string[];
    cwd: string;
    env: Record<string, string>;
    log: (line: string) => void;
}) {
    const child = Bun.spawn([...input.command], {
        cwd: input.cwd,
        env: input.env,
        stderr: 'ignore',
        stdin: 'pipe',
        stdout: 'pipe',
    });
    const waiting = new Map<number, ReturnType<typeof Promise.withResolvers<unknown>>>();
    const sessions = new Map<string, AcpSessionHandlers>();
    let nextId = 0;
    let alive = true;
    let closing = false;
    let stopped = new Error(stoppedText);

    const send = (message: object) => {
        child.stdin.write(`${wellFormedJson({ jsonrpc: '2.0', ...message })}\n`);
        child.stdin.flush();
    };

    const permit = (id: number | string, params: unknown) => {
        const { options, sessionId, toolCall } = permissionParams.parse(params);
        const isAllowed =
            sessions.get(sessionId)?.allows(toolCall.name, toolCall.toolCallId) ?? false;
        const wanted = isAllowed ? 'allow_once' : 'reject_once';
        const option = options.find(({ kind }) => kind === wanted);
        send({
            id,
            result: {
                outcome: option
                    ? { optionId: option.optionId, outcome: 'selected' }
                    : { outcome: 'cancelled' },
            },
        });
    };

    const receive = (line: string) => {
        const { error, id, method, params, result } = messageSchema.parse(JSON.parse(line));
        if (method === 'session/update') {
            const { sessionId, update } = updateParams.parse(params);
            sessions.get(sessionId)?.update(update);
            return;
        }
        if (method === 'session/request_permission' && id !== undefined) {
            permit(id, params);
            return;
        }
        if (method !== undefined) {
            if (id !== undefined) {
                input.log(`Haus refused Antigravity's request ${method}.`);
                send({
                    error: { code: methodNotFound, message: 'Haus does not answer this.' },
                    id,
                });
            }
            return;
        }
        const pending = typeof id === 'number' ? waiting.get(id) : undefined;
        if (typeof id !== 'number' || !pending) {
            return;
        }
        waiting.delete(id);
        if (error) {
            pending.reject(new AcpError(error.code, error.message));
        } else {
            pending.resolve(result);
        }
    };

    readLines(child.stdout, receive).catch((error: unknown) => {
        input.log(`Haus could not read an Antigravity message: ${String(error).slice(0, 400)}`);
        child.kill('SIGKILL');
    });

    const exited = child.exited.then((code) => {
        alive = false;
        if (!closing) {
            input.log(`Antigravity exited with code ${code}.`);
        }
        for (const pending of waiting.values()) {
            pending.reject(stopped);
        }
        waiting.clear();
        return stopped;
    });

    const close = async (reason?: Error) => {
        closing = true;
        stopped = reason ?? stopped;
        child.kill('SIGKILL');
        await exited;
    };

    return {
        get alive() {
            return alive;
        },
        callTool(sessionId: string, call: CodexToolCall) {
            return (
                sessions.get(sessionId)?.call(call) ??
                Promise.resolve(failed('No Haus run is active for this tool call.'))
            );
        },
        close,
        exited,
        listen(sessionId: string, handlers: AcpSessionHandlers) {
            sessions.set(sessionId, handlers);
            return () => {
                if (sessions.get(sessionId) === handlers) {
                    sessions.delete(sessionId);
                }
            };
        },
        notify(method: string, params: object) {
            if (alive) {
                send({ method, params });
            }
        },
        async opening<Opened>(signal: AbortSignal | undefined, open: () => Promise<Opened>) {
            signal?.throwIfAborted();
            const onAbort = () => void close();
            signal?.addEventListener('abort', onAbort);
            try {
                return await open();
            } finally {
                signal?.removeEventListener('abort', onAbort);
            }
        },
        pid: child.pid,
        request(method: string, params: object) {
            if (!alive) {
                return Promise.reject(stopped);
            }
            nextId += 1;
            const pending = Promise.withResolvers<unknown>();
            waiting.set(nextId, pending);
            send({ id: nextId, method, params });
            return pending.promise;
        },
    };
}
