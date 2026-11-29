import { expect, test } from 'bun:test';
import type { AgentApiRequest, AgentApiRequester } from '../agent-api-client.ts';
import { commandGroups } from '../agent-cli.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import { runConnectionGrant, runConnectionList } from './agent-connection.ts';

const linear = `mcp_${'l'.repeat(16)}`;
const design = { id: `cht_${'d'.repeat(16)}`, key: 'DES', name: 'design' };

function args(values: Record<string, string>): ParsedArgs {
    return { flags: {}, help: false, positionals: [], valueLists: {}, values };
}

function requester(seen: { input: AgentApiRequest; route: string }[], response: unknown) {
    return {
        request(route, schema, input) {
            seen.push({ input: input ?? {}, route });
            return Promise.resolve(schema.parse(response));
        },
    } satisfies AgentApiRequester;
}

test('the connection family lists, grants, and revokes', () => {
    expect(commandGroups.connection.map((sub) => sub.name)).toEqual(['list', 'grant', 'revoke']);
});

test('connection list shows each connection, its state, and the Projects that have it', async () => {
    const output: string[] = [];
    await runConnectionList({
        client: requester([], {
            connections: [
                {
                    connected: true,
                    id: linear,
                    // A key a newer Server adds never breaks an older Computer.
                    lastUsedAt: '2026-11-14T00:00:00.000Z',
                    name: 'Linear',
                    projects: [design],
                },
                { connected: false, id: `mcp_${'n'.repeat(16)}`, name: 'Notion', projects: [] },
            ],
        }),
        write: (text) => output.push(text),
    });
    expect(output.join('')).toBe(
        `Linear (${linear}) · connected · #design\nNotion (mcp_${'n'.repeat(16)}) · not connected · no Projects\n`
    );
});

test('connection grant posts the named Project and connection and confirms the change', async () => {
    const seen: { input: AgentApiRequest; route: string }[] = [];
    const output: string[] = [];
    await runConnectionGrant(args({ '--connection': 'Linear', '--project': ' DES ' }), true, {
        client: requester(seen, {
            changed: true,
            connection: { id: linear, name: 'Linear' },
            enabled: true,
            project: design,
        }),
        write: (text) => output.push(text),
    });
    expect(seen).toEqual([
        {
            input: { body: { connection: 'Linear', project: 'DES' }, method: 'POST' },
            route: '/api/agent/connections/grant',
        },
    ]);
    expect(output.join('')).toBe('Everyone in #design can now use Linear.\n');
});

test('a repeated revoke says nothing changed', async () => {
    const seen: { input: AgentApiRequest; route: string }[] = [];
    const output: string[] = [];
    await runConnectionGrant(args({ '--connection': linear, '--project': '#design' }), false, {
        client: requester(seen, {
            changed: false,
            connection: { id: linear, name: 'Linear' },
            enabled: false,
            project: design,
        }),
        write: (text) => output.push(text),
    });
    expect(seen[0]?.route).toBe('/api/agent/connections/revoke');
    expect(output.join('')).toBe('#design did not have Linear. Nothing changed.\n');
});

test('grant needs both a Project and a connection', async () => {
    const run = runConnectionGrant(args({ '--project': 'DES' }), true, {
        client: requester([], {}),
        write: () => undefined,
    });
    await expect(run).rejects.toBeInstanceOf(AgentCliError);
    await expect(run).rejects.toThrow(/--project and --connection/u);
});
