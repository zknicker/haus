import { randomBytes, timingSafeEqual } from 'node:crypto';
import * as z from 'zod';
import type { ToolOutcome } from '../run-context.ts';
import { codexMcpCall } from './codex-messages.ts';
import { wellFormedJson } from './codex-rpc.ts';
import { type CodexToolCall, failed, type McpToolSpecs } from './codex-tools.ts';

const requestSchema = z.object({
    id: z.union([z.number(), z.string()]).optional(),
    method: z.string(),
    params: z.unknown().optional(),
});
const initializeParams = z.object({ protocolVersion: z.string() });
const methodNotFound = -32_601;

interface CodexToolClient {
    call(threadId: string, call: CodexToolCall): Promise<ToolOutcome>;
    readonly tools: McpToolSpecs;
}

interface Admitted extends CodexToolClient {
    readonly secret: Buffer;
}

export type CodexToolServer = ReturnType<typeof createCodexToolServer>;

export function createCodexToolServer(
    readCall: (params: unknown) => Omit<CodexToolCall, 'signal'> & { threadId: string } = (
        params
    ) => codexMcpCall.parse(params)
) {
    const clients = new Set<Admitted>();
    let server: ReturnType<typeof listen> | null = null;
    const listen = () =>
        Bun.serve({ fetch: answer, hostname: '127.0.0.1', idleTimeout: 0, port: 0 });

    const clientOf = (request: Request) => {
        const offered = Buffer.from(request.headers.get('authorization') ?? '');
        return [...clients].find(
            ({ secret }) => secret.length === offered.length && timingSafeEqual(secret, offered)
        );
    };

    const answer = async (request: Request) => {
        const client = clientOf(request);
        if (!client) {
            return new Response(null, { status: 401 });
        }
        if (request.method !== 'POST') {
            return new Response(null, { status: 405 });
        }
        const { id, method, params } = requestSchema.parse(await request.json());
        if (id === undefined) {
            return new Response(null, { status: 202 });
        }
        const reply = (body: object) =>
            new Response(wellFormedJson({ id, jsonrpc: '2.0', ...body }), {
                headers: { 'content-type': 'application/json' },
            });
        switch (method) {
            case 'initialize':
                return reply({
                    result: {
                        capabilities: { tools: {} },
                        protocolVersion: initializeParams.parse(params).protocolVersion,
                        serverInfo: { name: 'haus', version: '1' },
                    },
                });
            case 'tools/list':
                return reply({ result: { tools: client.tools } });
            case 'tools/call': {
                const { threadId, ...call } = readCall(params);
                const outcome = await client
                    .call(threadId, { ...call, signal: request.signal })
                    .catch(failed);
                return reply({
                    result: { content: outcome.content, isError: outcome.isError },
                });
            }
            default:
                return reply({
                    error: { code: methodNotFound, message: `Haus does not answer ${method}.` },
                });
        }
    };

    return {
        admit(client: CodexToolClient) {
            server ??= listen();
            const token = randomBytes(32).toString('base64url');
            const admitted = { ...client, secret: Buffer.from(`Bearer ${token}`) };
            clients.add(admitted);
            return {
                dismiss: () => void clients.delete(admitted),
                token,
                url: `http://127.0.0.1:${server.port}/mcp`,
            };
        },
        async close() {
            await server?.stop(true);
            server = null;
        },
    };
}
