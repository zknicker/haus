import { expect, test } from 'bun:test';
import { runAgentCliProcess, withAgentServer } from '../agent-cli.test-support.ts';
import { SKILL_SUBCOMMANDS } from './agent-skill.ts';

const summary = { description: 'Verify releases', id: 'release-checks', name: 'release-checks' };

test('skill offers only the reads the Server serves', () => {
    expect(SKILL_SUBCOMMANDS.map(({ name }) => name)).toEqual(['list', 'view']);
});

test('skill list and view print the skills and the folder that holds them', async () => {
    await withAgentServer(
        (path) =>
            Response.json(
                path === '/api/agent/skills'
                    ? { skills: [summary] }
                    : {
                          ...summary,
                          content: '# Release checks',
                          hash: 'a'.repeat(64),
                          supportFiles: [{ hash: 'b'.repeat(64), path: 'references/checklist.md' }],
                      }
            ),
        async (env, requests) => {
            const list = await runAgentCliProcess(['skill', 'list'], env);
            expect(list.stdout).toBe(
                'release-checks — Verify releases\nRead one with haus skill view <skillId>. Each is a folder you edit at drive/agents/<your handle>/skills/<skillId>/.\n'
            );
            const view = await runAgentCliProcess(['skill', 'view', 'release-checks'], env);
            expect(view.stdout).toBe(
                '# Release checks\n\nFolder: drive/agents/<your handle>/skills/release-checks/\nSupport files in it:\n- references/checklist.md\n'
            );
            expect(requests.map(({ method, path }) => `${method} ${path}`)).toEqual([
                'GET /api/agent/skills',
                'GET /api/agent/skills/release-checks',
            ]);
        }
    );
});
