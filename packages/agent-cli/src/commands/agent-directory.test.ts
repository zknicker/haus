import { expect, test } from 'bun:test';
import type { AgentApiRequest, AgentApiRequester } from '../agent-api-client.ts';
import type { ParsedArgs } from '../parse.ts';
import { runServerInfo } from './agent-directory.ts';

function args(values: Record<string, string>) {
    return { flags: {}, help: false, positionals: [], valueLists: {}, values } satisfies ParsedArgs;
}

function requester(seen: AgentApiRequest[], response: unknown, routes: string[] = []) {
    return {
        request(path, schema, input) {
            routes.push(path);
            seen.push(input ?? {});
            return Promise.resolve(schema.parse(response));
        },
    } satisfies AgentApiRequester;
}

test('server info --projects asks for Projects alone', async () => {
    const seen: AgentApiRequest[] = [];
    await runServerInfo(
        { ...args({}), flags: { '--projects': true } },
        {
            client: requester(seen, {
                agents: [],
                channels: [],
                hasMore: { agents: false, channels: false, humans: false, projects: false },
                humans: [],
                limit: 50,
                offset: 0,
                projects: [],
                total: { agents: 1, channels: 1, humans: 1, projects: 0 },
            }),
            write: () => undefined,
        }
    );

    expect(seen[0]?.query).toEqual({ projects: true });
});

test('server directory gives copyable ID-backed references for people and agents', async () => {
    const output: string[] = [];
    await runServerInfo(args({}), {
        client: requester([], {
            agents: [{ description: 'Ads', handle: 'beacon', id: 'agt_beacon' }],
            channels: [],
            hasMore: { agents: false, channels: false, humans: false, projects: false },
            humans: [{ description: 'Owner', handle: 'knicker', id: 'usr_zach' }],
            limit: 50,
            offset: 0,
            projects: [],
            total: { agents: 1, channels: 0, humans: 1, projects: 0 },
        }),
        write: (text) => output.push(text),
    });

    expect(output.join('')).toContain('[@beacon](agent://agt_beacon) — Ads');
    expect(output.join('')).toContain('[@knicker](user://usr_zach) [timezone: unknown] — Owner');
    expect(output.join('')).toContain('keep its identity across handle changes');
});

test('people lookup shows each human’s timezone so Agents can resolve calendar reminders', async () => {
    const output: string[] = [];
    await runServerInfo(args({}), {
        client: requester([], {
            agents: [],
            channels: [],
            hasMore: { agents: false, channels: false, humans: false, projects: false },
            humans: [
                {
                    description: null,
                    handle: 'zach',
                    id: 'usr_zach',
                    timezone: 'America/New_York',
                },
                { description: null, handle: 'kai', id: 'usr_kai', timezone: null },
            ],
            limit: 50,
            offset: 0,
            projects: [],
            total: { agents: 0, channels: 0, humans: 2, projects: 0 },
        }),
        write: (text) => output.push(text),
    });

    expect(output.join('')).toContain('[@zach](user://usr_zach) [timezone: America/New_York]');
    expect(output.join('')).toContain('[@kai](user://usr_kai) [timezone: unknown]');
});
