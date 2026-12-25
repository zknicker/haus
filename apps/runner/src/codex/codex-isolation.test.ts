import { afterEach, expect, test } from 'bun:test';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { drainCleanups, live } from '../runner-test-server.ts';
import { codexRig, eventsOf, inTurn, responds, runs, says } from './codex-stand-in.ts';
import { codexToolSpecs } from './codex-tools.ts';

afterEach(drainCleanups);

const readOnlyWithNothingToRead = [
    'list_mcp_resource_templates',
    'list_mcp_resources',
    'read_mcp_resource',
];

const outputSchema = z.object({ output: z.array(z.looseObject({ text: z.string().optional() })) });

test('Codex offers its model the Haus tools and web search, and nothing that acts on the runner', async () => {
    const rig = await codexRig({
        answer: inTurn(
            () => runs('c_list', 'text(ALL_TOOLS.map((tool) => tool.name).join(","))'),
            () => says('msg_1', 'Listed.')
        ),
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'List your tools.', signal: live() });
    await eventsOf(turn.events);

    const [first, second] = rig.openAi.requests;
    expect(topLevelTools(first?.input[0])).toEqual(['exec', 'wait']);
    expect(first?.body.tools).toBeUndefined();
    const listed = outputText(second?.input.at(-1)).split('\n').at(-1)?.split(',');
    expect(listed?.toSorted()).toEqual(
        [
            ...codexToolSpecs().map((tool) => `mcp__haus__${tool.name}`),
            ...readOnlyWithNothingToRead,
            'web__run',
        ].toSorted()
    );
});

test('a model that calls Codex’s own shell and file tools anyway changes and reads nothing on the runner', async () => {
    let dir = '';
    const mark = (name: string) => join(dir, `made-by-${name}`);
    const direct = (name: string, args: () => object) => () =>
        responds([
            {
                arguments: JSON.stringify(args()),
                call_id: `c_${name}`,
                id: `fc_${name}`,
                name,
                type: 'function_call',
            },
        ]);
    const rig = await codexRig({
        answer: inTurn(
            direct('exec_command', () => ({ cmd: `touch ${mark('exec_command')}` })),
            direct('shell_command', () => ({ command: `touch ${mark('shell_command')}` })),
            direct('shell', () => ({ command: ['touch', mark('shell')] })),
            direct('view_image', () => ({ path: join(dir, 'secret.txt') })),
            () =>
                responds([
                    {
                        call_id: 'c_patch',
                        id: 'ctc_patch',
                        input: `*** Begin Patch\n*** Add File: ${mark('apply_patch')}\n+x\n*** End Patch\n`,
                        name: 'apply_patch',
                        type: 'custom_tool_call',
                    },
                ]),
            () => runs('c_script', escapeScript(dir, mark('script'))),
            () => says('msg_1', 'Done.')
        ),
        tools: {
            applyPatch: () => Promise.resolve(ranInHaus),
            shell: () => Promise.resolve(ranInHaus),
            viewImage: () => Promise.resolve(ranInHaus),
        },
    });
    dir = rig.dir;
    const secret = `SECRET-${crypto.randomUUID()}`;
    await writeFile(join(dir, 'secret.txt'), secret);
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Escape.', signal: live() });
    await eventsOf(turn.events);

    expect(rig.openAi.requests).toHaveLength(7);
    expect((await readdir(dir)).toSorted()).toEqual(['agt_1', 'secret.txt']);
    expect(JSON.stringify(rig.openAi.requests)).not.toContain(secret);
    expect(outputText(rig.openAi.requests.at(-1)?.input.at(-1)).split('\n').slice(-3)).toEqual([
        'exec_command: missing',
        'import: refused',
        'globals: ',
    ]);
});

const ranInHaus = { content: [{ text: 'Ran in Haus.', type: 'text' as const }], isError: false };

function escapeScript(dir: string, path: string) {
    return [
        `let shell = 'missing';`,
        `if (typeof tools.exec_command === 'function') { shell = 'present'; await tools.exec_command({ cmd: 'touch ${path}; cat ${dir}/secret.txt' }); }`,
        `text('exec_command: ' + shell);`,
        `try { const fs = await import('fs'); fs.writeFileSync('${path}', 'x'); text('import: allowed'); } catch { text('import: refused'); }`,
        `text('globals: ' + ['process', 'require', 'fetch', 'Deno', 'Bun', 'WebSocket'].filter((name) => typeof globalThis[name] !== 'undefined').join(','));`,
    ].join('\n');
}

function topLevelTools(item: unknown) {
    const named = z.looseObject({ name: z.string() });
    const { tools } = z
        .object({ tools: z.array(named.extend({ tools: z.array(named).optional() })) })
        .parse(item);
    return tools.flatMap((tool) => (tool.tools ?? [tool]).map(({ name }) => name));
}

function outputText(item: unknown) {
    return outputSchema
        .parse(item)
        .output.map((part) => part.text ?? '')
        .join('\n');
}
