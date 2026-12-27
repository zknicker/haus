import * as z from 'zod';
const target = z.looseObject({ targetId: z.string() });
const event = z.looseObject({
    method: z.string().optional(),
    result: z.looseObject({ targetInfos: z.array(target).optional() }).optional(),
    params: z
        .looseObject({ targetInfo: target.optional(), targetId: z.string().optional() })
        .optional(),
});
function filter(text: string, id: string) {
    const message = event.parse(JSON.parse(text));
    if (message.result?.targetInfos) {
        message.result.targetInfos = message.result.targetInfos.filter(
            (page) => page.targetId === id
        );
        return JSON.stringify(message);
    }
    if (message.method?.startsWith('Target.')) {
        const other = message.params?.targetId ?? message.params?.targetInfo?.targetId;
        if (other && other !== id) {
            return null;
        }
    }
    return text;
}

const request = z.object({
    id: z.number(),
    method: z.string(),
    params: z.object({ targetId: z.string().optional() }).optional(),
    sessionId: z.string().optional(),
});
export function tabEndpoint(endpoint: string, allowed: (id: string) => boolean) {
    const token = crypto.randomUUID();
    const server = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        fetch(req, server) {
            const [, key, id] = new URL(req.url).pathname.split('/');
            if (
                key === token &&
                id &&
                allowed(id) &&
                !req.headers.has('origin') &&
                server.upgrade(req, {
                    data: { id, upstream: new WebSocket(endpoint), pending: [] },
                })
            ) {
                return;
            }
            return new Response(null, { status: 403 });
        },
        websocket: {
            data: {} as { id: string; upstream: WebSocket; pending: string[] },
            idleTimeout: 0,
            open(client) {
                const { id, upstream, pending } = client.data;
                upstream.onopen = () => {
                    for (const message of pending) {
                        upstream.send(message);
                    }
                    pending.length = 0;
                };
                upstream.onmessage = (event) => {
                    try {
                        const text = filter(String(event.data), id);
                        if (text) {
                            client.send(text);
                        }
                    } catch {
                        client.close();
                    }
                };
                upstream.onerror = () => client.close();
                upstream.onclose = () => client.close();
            },
            message(client, data) {
                const { id, upstream, pending } = client.data;
                const text = String(data);
                const cmd = request.parse(JSON.parse(text));
                if (
                    !allowed(id) ||
                    (!cmd.sessionId &&
                        ![
                            'Target.setDiscoverTargets',
                            'Target.getTargets',
                            'Target.attachToTarget',
                            'Target.activateTarget',
                            'Target.detachFromTarget',
                            'Browser.getVersion',
                            'Browser.getWindowForTarget',
                        ].includes(cmd.method)) ||
                    cmd.method === 'Target.createTarget' ||
                    (cmd.params?.targetId && cmd.params.targetId !== id)
                ) {
                    client.send(
                        JSON.stringify({
                            id: cmd.id,
                            error: { code: -32000, message: 'Use an Agent tab.' },
                        })
                    );
                    return;
                }
                if (upstream.readyState === WebSocket.CONNECTING) {
                    pending.push(text);
                } else {
                    upstream.send(text);
                }
            },
            close(client) {
                client.data.upstream.close();
            },
        },
    });
    return {
        address: (id: string) => 'ws://127.0.0.1:' + server.port + '/' + token + '/' + id,
        close: () => server.stop(true),
    };
}
