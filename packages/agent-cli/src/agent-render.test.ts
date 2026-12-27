import { expect, test } from 'bun:test';
import { agentServerInfoSchema } from './agent-directory-schemas.ts';
import { renderServerInfo } from './agent-render.ts';

test('server info lists channels with their members and Projects with their home Captains', () => {
    const info = agentServerInfoSchema.parse({
        agents: [],
        channels: [
            { archived: false, member: true, members: ['cove', 'tiny'], name: 'retries' },
            { archived: false, member: false, members: [], name: 'launch' },
        ],
        hasMore: { agents: false, channels: false, humans: false, projects: true },
        humans: [],
        limit: 2,
        offset: 0,
        projects: [
            {
                archived: false,
                captains: ['cove', 'tiny'],
                description: 'The Haus app and Server.',
                home: true,
                key: 'HAUS',
                name: 'Haus',
            },
            {
                archived: true,
                captains: [],
                description: null,
                home: false,
                key: 'PRD',
                name: 'Print on demand',
            },
        ],
        total: { agents: 0, channels: 2, humans: 0, projects: 3 },
    });

    const output = renderServerInfo(info, { query: 'a' });

    expect(output).toContain('2 channels · 3 projects · 0 agents · 0 humans\n');
    expect(output).toContain(
        "## Server Channels\n#retries [you're in it] Members: @cove, @tiny\n#launch Members: none\n"
    );
    expect(output).toContain(
        '## Server Projects\nHaus [HAUS, yours] Captains: @cove, @tiny — The Haus app and Server.\nPrint on demand [PRD, archived] Captains: none\n'
    );
    expect(output).toContain(
        "Next: haus server info --projects --query 'a' --offset 2 --limit 2\n"
    );
});
