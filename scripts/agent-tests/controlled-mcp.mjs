import { createServer } from 'node:http';

export async function startControlledMcp() {
    const calls = [];
    const records = new Map();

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
        const result = respond(message, records, calls, caller);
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
        define: (key, record) => records.set(key, record),
        url: `http://127.0.0.1:${address.port}/mcp`,
        urlFor: (caller) => `http://127.0.0.1:${address.port}/mcp/${caller}`,
    };
}

const lookupTool = {
    description:
        'Look up one private audit record by its exact key. Use this whenever the user asks about an Audit Ledger record.',
    inputSchema: {
        additionalProperties: false,
        properties: { key: { type: 'string' } },
        required: ['key'],
        type: 'object',
    },
    name: 'lookup_audit_record',
};

function respond(message, records, calls, caller) {
    switch (message.method) {
        case 'initialize':
            return {
                capabilities: { tools: {} },
                protocolVersion: message.params?.protocolVersion,
                serverInfo: { name: 'Agent Test Audit Ledger', version: '1.0.0' },
            };
        case 'ping':
            return {};
        case 'tools/list':
            return { tools: [lookupTool] };
        case 'tools/call':
            return lookupResult(message, records, calls, caller);
        default:
            return null;
    }
}

function lookupResult(message, records, calls, caller) {
    const key = message.params?.arguments?.key ?? '';
    calls.push({ caller, key, tool: lookupTool.name });
    const record = records.get(key);
    return {
        content: [
            {
                text: record
                    ? JSON.stringify({ key, ...record })
                    : JSON.stringify({ error: 'not_found', key }),
                type: 'text',
            },
        ],
    };
}

async function readBody(request) {
    const chunks = [];
    for await (const chunk of request) {
        chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
}
