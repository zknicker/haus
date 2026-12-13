import { createServer } from 'node:http';

export async function startControlledMcp(tools) {
    const calls = [];

    const server = createServer(async (request, response) => {
        if (request.method !== 'POST') {
            response.writeHead(405).end();
            return;
        }

        const message = JSON.parse(await readBody(request));
        if (message.id === undefined) {
            response.writeHead(202).end();
            return;
        }

        const caller = (request.url ?? '').split('?')[0].split('/').filter(Boolean)[1] ?? null;
        const result = respond(message, tools, calls, caller);
        const reply = result
            ? { id: message.id, jsonrpc: '2.0', result }
            : {
                  error: { code: -32_601, message: `Method not found: ${message.method}` },
                  id: message.id,
                  jsonrpc: '2.0',
              };
        response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(reply));
    });

    await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolve);
    });
    const address = server.address();
    if (!address || typeof address === 'string') {
        throw new Error('Controlled MCP did not bind a TCP port.');
    }

    return {
        calls,
        close: async () => {
            server.closeAllConnections();
            if (!server.listening) {
                return;
            }
            await new Promise((resolve, reject) =>
                server.close((error) =>
                    error && error.code !== 'ERR_SERVER_NOT_RUNNING' ? reject(error) : resolve()
                )
            );
        },

        url: `http://127.0.0.1:${address.port}/mcp`,
        urlFor: (caller) => `http://127.0.0.1:${address.port}/mcp/${caller}`,
    };
}

function respond(message, tools, calls, caller) {
    switch (message.method) {
        case 'initialize':
            return {
                capabilities: { tools: {} },
                protocolVersion: message.params?.protocolVersion,
                serverInfo: { name: 'Haus local fixture', version: '1.0.0' },
            };
        case 'ping':
            return {};
        case 'tools/list':
            return {
                tools: Object.entries(tools).map(([name, { description, inputSchema }]) => ({
                    name,
                    description,
                    inputSchema,
                })),
            };
        case 'tools/call':
            return execute(message.params, tools, calls, caller);
        default:
            return null;
    }
}

function execute({ name, arguments: input = {} }, tools, calls, caller) {
    if (!Object.hasOwn(tools, name)) {
        return null;
    }
    calls.push({ name, input, caller, at: Date.now() });
    try {
        const result = tools[name].execute(input);
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
    } catch (error) {
        return { isError: true, content: [{ type: 'text', text: String(error) }] };
    }
}
async function readBody(request) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}
