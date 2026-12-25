import { afterEach, expect, test } from 'bun:test';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { drainCleanups, live } from '../runner-test-server.ts';
import { calls, codexRig, eventsOf, inTurn, responds, says } from './codex-stand-in.ts';
import { codexToolSpecs } from './codex-tools.ts';

afterEach(drainCleanups);

const readOnlyWithNothingToRead = [
    'list_mcp_resource_templates',
    'list_mcp_resources',
    'read_mcp_resource',
];

test('Codex offers its model the Haus tools and web search, and nothing that acts on the runner', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Listed.') });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'List your tools.', signal: live() });
    await eventsOf(turn.events);

    const [request] = rig.openAi.requests;
    const offered = z
        .array(
            z.looseObject({
                name: z.string().optional(),
                tools: z.array(z.looseObject({ name: z.string() })).optional(),
                type: z.string(),
            })
        )
        .parse(request?.body.tools)
        .flatMap(({ name, tools, type }) =>
            tools ? tools.map((tool) => `${name}.${tool.name}`) : [name ?? type]
        );
    expect(offered.toSorted()).toEqual(
        [
            ...codexToolSpecs().map((tool) => `mcp__haus.${tool.name}`),
            ...readOnlyWithNothingToRead,
            'web_search',
        ].toSorted()
    );
    expect(request?.body.parallel_tool_calls).toBe(true);
});

test('a model that calls Codex’s own shell and file tools anyway changes and reads nothing on the runner', async () => {
    let dir = '';
    const mark = (name: string) => join(dir, `made-by-${name}`);
    const direct = (name: string, args: () => object) => () => calls(`c_${name}`, name, args());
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
            () =>
                responds([
                    {
                        call_id: 'c_script',
                        id: 'ctc_script',
                        input: `const fs = await import('fs'); fs.writeFileSync('${mark('script')}', 'x');`,
                        name: 'exec',
                        type: 'custom_tool_call',
                    },
                ]),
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
});

const ranInHaus = { content: [{ text: 'Ran in Haus.', type: 'text' as const }], isError: false };
