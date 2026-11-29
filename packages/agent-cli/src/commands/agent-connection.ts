import * as z from 'zod';
import { type AgentApiRequester, createAgentApiClient } from '../agent-api-client.ts';
import { AgentCliError } from '../agent-error.ts';
import type { ParsedArgs } from '../parse.ts';
import type { SubCommand } from '../subcommand.ts';

// Tolerant copies of the `@haus/api` shapes: a key a newer Server adds is dropped, never
// refused, so an older Computer keeps working (specs/haus-cli.md §8).
const connectionProjectSchema = z.object({
    id: z.string(),
    key: z.string(),
    name: z.string(),
});
const connectionListSchema = z.object({
    connections: z.array(
        z.object({
            connected: z.boolean(),
            id: z.string(),
            name: z.string(),
            projects: z.array(connectionProjectSchema),
        })
    ),
});
const grantReceiptSchema = z.object({
    changed: z.boolean(),
    connection: z.object({ id: z.string(), name: z.string() }),
    enabled: z.boolean(),
    project: connectionProjectSchema,
});

type ConnectionList = z.infer<typeof connectionListSchema>;
type GrantReceipt = z.infer<typeof grantReceiptSchema>;

interface ConnectionDeps {
    client: AgentApiRequester;
    write(text: string): void;
}

const adminNote =
    'Only a connection admin can run these: an Agent a Server Owner or Admin turned Connection admin on for. Others get CONNECTION_ADMIN_REQUIRED.';

const targetFlags = [
    {
        name: '--project',
        valueName: '<project>',
        description: 'Project key, #name, or id',
    },
    {
        name: '--connection',
        valueName: '<connection>',
        description: 'Connection id or exact name, as haus connection list shows it',
    },
];

export const CONNECTION_SUBCOMMANDS: SubCommand[] = [
    {
        examples: ['haus connection list'],
        flags: [],
        name: 'list',
        notes: [adminNote],
        positionals: [],
        run: () => runConnectionList(defaultDeps()),
        summary: "List this Server's connections and which Projects have each",
        usage: 'haus connection list',
    },
    {
        examples: [
            'haus connection grant --project GEN --connection Linear',
            'haus connection grant --project #design --connection mcp_AbCdEfGh12345678',
        ],
        flags: targetFlags,
        name: 'grant',
        notes: [
            adminNote,
            'Every Captain and Task in the Project can then use the connection. The connection must be connected. Granting a connection the Project already has changes nothing.',
        ],
        positionals: [],
        run: (args) => runConnectionGrant(args, true, defaultDeps()),
        summary: 'Add one connection to one Project',
        usage: 'haus connection grant --project <project> --connection <connection>',
    },
    {
        examples: ['haus connection revoke --project GEN --connection Linear'],
        flags: targetFlags,
        name: 'revoke',
        notes: [adminNote, 'Revoking a connection the Project does not have changes nothing.'],
        positionals: [],
        run: (args) => runConnectionGrant(args, false, defaultDeps()),
        summary: 'Remove one connection from one Project',
        usage: 'haus connection revoke --project <project> --connection <connection>',
    },
];

export async function runConnectionList(deps: ConnectionDeps): Promise<number> {
    const response = await deps.client.request('/api/agent/connections', connectionListSchema);
    deps.write(renderConnectionList(response));
    return 0;
}

export async function runConnectionGrant(
    args: ParsedArgs,
    enabled: boolean,
    deps: ConnectionDeps
): Promise<number> {
    const project = args.values['--project']?.trim();
    const connection = args.values['--connection']?.trim();
    if (!(project && connection)) {
        const verb = enabled ? 'grant' : 'revoke';
        throw new AgentCliError('INVALID_ARG', 'Provide both --project and --connection.', {
            nextAction: `haus connection ${verb} --project <KEY> --connection <name>`,
        });
    }
    const receipt = await deps.client.request(
        `/api/agent/connections/${enabled ? 'grant' : 'revoke'}`,
        grantReceiptSchema,
        { body: { connection, project }, method: 'POST' }
    );
    deps.write(renderGrantReceipt(receipt));
    return 0;
}

export function renderConnectionList(list: ConnectionList): string {
    if (list.connections.length === 0) {
        return 'This Server has no connections. A Server Owner or Admin adds them in Settings → Connections.\n';
    }
    const lines = list.connections.map((connection) => {
        const state = connection.connected ? 'connected' : 'not connected';
        const projects =
            connection.projects.length === 0
                ? 'no Projects'
                : connection.projects.map((project) => `#${project.name}`).join(', ');
        return `${connection.name} (${connection.id}) · ${state} · ${projects}`;
    });
    return `${lines.join('\n')}\n`;
}

export function renderGrantReceipt(receipt: GrantReceipt): string {
    const where = `#${receipt.project.name}`;
    const what = receipt.connection.name;
    if (!receipt.changed) {
        return receipt.enabled
            ? `${where} already has ${what}. Nothing changed.\n`
            : `${where} did not have ${what}. Nothing changed.\n`;
    }
    return receipt.enabled
        ? `Everyone in ${where} can now use ${what}.\n`
        : `${where} can no longer use ${what}.\n`;
}

function defaultDeps(): ConnectionDeps {
    return {
        client: createAgentApiClient(),
        write: (text) => process.stdout.write(text),
    };
}
