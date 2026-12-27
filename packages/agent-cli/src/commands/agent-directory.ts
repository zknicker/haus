import { type AgentApiRequester, createAgentApiClient } from '../agent-api-client.ts';
import { agentServerInfoSchema } from '../agent-directory-schemas.ts';
import { renderServerInfo } from '../agent-render.ts';
import type { ParsedArgs } from '../parse.ts';
import type { SubCommand } from '../subcommand.ts';
import { optionalInteger } from './agent-command-utils.ts';

interface DirectoryDeps {
    client: AgentApiRequester;
    write(text: string): void;
}

export const SERVER_SUBCOMMANDS: SubCommand[] = [
    {
        examples: [
            'haus server info',
            'haus server info --projects',
            'haus server info --agents --query research',
        ],
        flags: [
            { name: '--channels', description: 'List channels with their members' },
            { name: '--projects', description: 'List Projects with their home Captains' },
            { name: '--agents', description: 'List agents' },
            { name: '--humans', description: 'List humans' },
            {
                name: '--query',
                valueName: '<text>',
                description: 'Filter names, handles, keys and descriptions',
            },
            { name: '--limit', valueName: '<n>', description: 'Maximum rows per section' },
            { name: '--offset', valueName: '<n>', description: 'Server-side row offset' },
        ],
        name: 'info',
        positionals: [],
        run: (args) => runServerInfo(args, defaultDeps()),
        summary: 'List the channels, Projects, Agents and people on this Server',
        usage: 'haus server info [--channels|--projects|--agents|--humans] [--query <text>] [--limit <n>] [--offset <n>]',
    },
];

export async function runServerInfo(args: ParsedArgs, deps: DirectoryDeps) {
    const response = await deps.client.request('/api/agent/server', agentServerInfoSchema, {
        query: {
            agents: flagOrUndefined(args, '--agents'),
            channels: flagOrUndefined(args, '--channels'),
            humans: flagOrUndefined(args, '--humans'),
            limit: optionalInteger(args, '--limit', { minimum: 1 }),
            offset: optionalInteger(args, '--offset', { minimum: 0 }),
            projects: flagOrUndefined(args, '--projects'),
            query: args.values['--query'],
        },
    });
    deps.write(renderServerInfo(response, { query: args.values['--query'] }));
    return 0;
}

function flagOrUndefined(args: ParsedArgs, flag: string) {
    return (args.flags[flag] ? true : undefined) satisfies true | undefined;
}

function defaultDeps() {
    return {
        client: createAgentApiClient(),
        write: (text) => process.stdout.write(text),
    } satisfies DirectoryDeps;
}
