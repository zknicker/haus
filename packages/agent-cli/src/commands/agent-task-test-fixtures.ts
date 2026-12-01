import type * as z from 'zod';
import type { AgentApiRequest, AgentApiRequester } from '../agent-api-client.ts';
import type { ParsedArgs } from '../parse.ts';
import type { TaskDeps, TaskRow } from './agent-task-view.ts';

export const task: TaskRow = {
    archivedAt: null,
    createdAt: '2026-11-04T09:00:00.000Z',
    createdBy: { handle: 'kit', type: 'agent' },
    shortId: 'k3mq7xta',
    title: 'Rotate the signing key',
    updatedAt: '2026-11-04T10:00:00.000Z',
    version: 3,
};

type Responder = (route: string, input: AgentApiRequest | undefined) => unknown;

/**
 * A stub Agent API: records every call, answers with `respond`, and collects what is written.
 * A `null` stdin is an interactive terminal.
 */
export function harness(respond: Responder, stdin: string | null = 'From stdin\n') {
    const calls: { input: AgentApiRequest | undefined; route: string }[] = [];
    const lines: string[] = [];
    const client: AgentApiRequester = {
        request<T>(route: string, schema: z.ZodType<T>, input?: AgentApiRequest): Promise<T> {
            calls.push({ input, route });
            return Promise.resolve().then(() => schema.parse(respond(route, input)));
        },
    };
    const deps: TaskDeps = {
        client,
        readStdin: () =>
            stdin === null
                ? Promise.reject(new Error('Reading a terminal waits for EOF.'))
                : Promise.resolve(stdin),
        stdinIsTty: stdin === null,
        write: (text) => {
            lines.push(text);
        },
    };
    return {
        calls,
        lines,
        run: (
            action: (input: ParsedArgs, taskDeps: TaskDeps) => Promise<number>,
            parsed: ParsedArgs
        ) => action(parsed, deps),
    };
}

export function args(input: Partial<ParsedArgs> = {}): ParsedArgs {
    return { flags: {}, help: false, positionals: [], values: {}, ...input };
}
