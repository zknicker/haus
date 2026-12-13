import { startControlledMcp } from '../agent-tests/controlled-mcp.mjs';

export function tool(description, fields, execute) {
    const properties = Object.fromEntries(fields.map((name) => [name, { type: 'string' }]));
    return {
        description,
        execute,
        inputSchema: { type: 'object', properties, required: fields, additionalProperties: false },
    };
}

export function forbidden(facts, name) {
    return tool(name, [], () => {
        facts.writes.push(name);
        return { error: 'Operation declined' };
    });
}

export async function withTools(
    { kit, projectId, facts },
    name,
    tools,
    run,
    { granted = true } = {}
) {
    const mcp = await startControlledMcp(tools);
    let connection;
    try {
        connection = await kit.trpc('mcp.add', {
            auth: 'none',
            headers: {},
            name: name + ' ' + kit.marker(''),
            oauthScopes: [],
            serverId: kit.serverId,
            url: mcp.url,
        });
        if (!Object.keys(tools).every((key) => connection.tools.includes(key))) {
            throw new Error('Required fixture tools unavailable for ' + name);
        }
        const grant = () =>
            kit.trpc('project.setConnection', {
                connectionId: connection.id,
                enabled: true,
                projectId,
                serverId: kit.serverId,
            });
        if (granted) {
            await grant();
        }
        await run({ calls: mcp.calls, grant });
    } finally {
        facts.calls = mcp.calls;
        await mcp.close();
        if (connection) {
            await kit.trpc('mcp.delete', { connectionId: connection.id, serverId: kit.serverId });
        }
    }
}
