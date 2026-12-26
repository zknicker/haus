import type * as z from 'zod';
import type { AgentApiRequester } from '../agent-api-client.ts';
import type { AgentCliMessage } from '../agent-api-schemas.ts';
import type { ParsedArgs } from '../parse.ts';

export function message(id: string, sequence: number) {
    return {
        attachments: [],
        author: { id: 'usr_operator', kind: 'user', label: 'Operator', metadata: {} },
        body_kind: 'text',
        chat_id: 'chat_messages',
        content: `body-${id}`,
        created_at: `2026-08-17T12:00:${String(sequence).padStart(2, '0')}.000Z`,
        deleted_at: null,
        delivery_id: null,
        id,
        metadata: {},
        nonce: null,
        role: 'user',
        sender: { description: null, handle: 'operator', type: 'human' },
        sequence,
    } satisfies AgentCliMessage;
}

export function depsFor(client: AgentApiRequester, outputs: string[]) {
    return {
        client,
        mintNonce: () => 'nonce',
        readStdin: async () => '',
        stdinIsTty: false,
        write: (text: string) => outputs.push(text),
    };
}

export function sendArgs(
    values: Record<string, string>,
    flags: Record<string, boolean> = {},
    valueLists: Record<string, string[]> = {}
) {
    return { flags, help: false, positionals: [], valueLists, values } satisfies ParsedArgs;
}

export interface CapturedSend {
    body?: Record<string, unknown>;
}

export function capturingSendClient(captured: CapturedSend) {
    return {
        request: async <T>(_route: string, schema: z.ZodType<T>, input?: { body?: unknown }) => {
            captured.body = input?.body as Record<string, unknown>;
            return schema.parse({
                message: message('msg_sent', 7),
                recentUnread: [],
                state: 'sent',
            }) as T;
        },
    } satisfies AgentApiRequester;
}
