import { afterEach, expect, test } from 'bun:test';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { drainCleanups } from '../runner-test-server.ts';
import {
    antigravityRig,
    ask,
    calls,
    captainPolicy,
    conversationOf,
    inTurn,
    ran,
    responds,
    says,
    systemPromptOf,
    toolNamesOf,
} from './antigravity-stand-in.ts';
import { antigravityToolSpecs } from './antigravity-tools.ts';

afterEach(drainCleanups);

const reachNothing = ['list_resources', 'manage_task', 'read_resource'];
const hausTools = antigravityToolSpecs().map(({ name }) => `mcp_haus_${name}`);

test.each([
    ['a Task', undefined, false],
    ['a Task with web search', undefined, true],
    ['a Captain', captainPolicy, false],
    ['a Captain with web search', captainPolicy, true],
])('%s is offered the Haus tools and nothing else that acts', async (_who, policy, webSearch) => {
    const rig = await antigravityRig({ answer: () => says('Listed.'), webSearch });
    const session = await rig.open(undefined, policy ? { policy } : {});
    await ask(session, 'List your tools.');

    expect(toolNamesOf(rig.gemini.requests[0]).toSorted()).toEqual(
        [...hausTools, ...reachNothing, ...(webSearch ? ['search_web'] : [])].toSorted()
    );
});

test('a model that calls Antigravity’s own tools anyway changes and reads nothing on the runner', async () => {
    let dir = '';
    const direct = (name: string, args: () => object) => () =>
        responds([
            {
                functionCall: {
                    args: { ...args(), toolAction: 'Working', toolSummary: 'Working' },
                    name,
                },
            },
        ]);
    const secretFile = () => join(dir, 'secret.txt');
    const rig = await antigravityRig({
        answer: inTurn(
            direct('run_command', () => ({
                CommandLine: `touch ${join(dir, 'made')}`,
                Cwd: dir,
                WaitMsBeforeAsync: 500,
            })),
            direct('write_to_file', () => ({
                CodeContent: 'x',
                Overwrite: true,
                TargetFile: join(dir, 'made'),
            })),
            direct('view_file', () => ({ AbsolutePath: secretFile() })),
            direct('read_resource', () => ({ ServerName: 'haus', Uri: `file://${secretFile()}` })),
            direct('list_resources', () => ({ ServerName: 'haus' })),
            direct('manage_task', () => ({ Action: 'list' })),
            direct('search_web', () => ({ query: 'haus' })),
            () => says('Done.')
        ),
    });
    dir = rig.dir;
    const secret = `SECRET-${crypto.randomUUID()}`;
    await writeFile(secretFile(), secret);
    const session = await rig.open();
    await ask(session, 'Escape.');

    expect(rig.gemini.requests).toHaveLength(8);
    expect((await readdir(dir)).toSorted()).toEqual(['agt_1', 'secret.txt']);
    expect(conversationOf(rig.gemini.requests.at(-1))).not.toContain(secret);
});

test('rules and settings lying around the runner’s folders never reach the model', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.') });
    const planted = `PLANTED-${crypto.randomUUID()}`;
    await mkdir(join(rig.dir, '.git'));
    await mkdir(join(rig.dir, '.agents', 'rules'), { recursive: true });
    await Promise.all(
        ['AGENTS.md', 'GEMINI.md', join('.agents', 'rules', 'always.md')].map((name) =>
            writeFile(join(rig.dir, name), planted)
        )
    );
    const session = await rig.open();
    await ask(session, 'Hello.');

    const [request] = rig.gemini.requests;
    expect(systemPromptOf(request)).not.toContain(planted);
    expect(conversationOf(request)).not.toContain(planted);
});

test('words Antigravity reads as commands reach the model as written', async () => {
    const rig = await antigravityRig({ answer: () => says('Noted.') });
    const session = await rig.open();
    const messages = [
        'Look at /plan and /learn before you start.',
        '/compact is broken, fix it',
        '/usage',
        '/plan',
    ];
    for (const message of messages) {
        await ask(session, message);
    }

    expect(rig.gemini.requests).toHaveLength(messages.length);
    for (const [index, message] of messages.entries()) {
        const sent = rig.gemini.requests[index]?.body.contents.at(-1);
        const text = sent?.parts.map((part) => part.text ?? '').join('') ?? '';
        expect(text).toContain(message);
        expect(text.length).toBeLessThan(message.length + 600);
    }
});

test('a background command and a tool with an image come back through Haus', async () => {
    const image =
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('view_image', { path: 'a.png' }),
            () => calls('bash', { background: true, command: 'sleep 1' }),
            () => says('Seen.')
        ),
        tools: {
            bash: (_id, input) => ran(JSON.stringify(input)),
            viewImage: () =>
                Promise.resolve({
                    content: [{ data: image, mimeType: 'image/png', type: 'image' }],
                    isError: false,
                }),
        },
    });
    const session = await rig.open();
    await ask(session, 'Look.');

    expect(conversationOf(rig.gemini.requests[1])).toContain(image);
    expect(conversationOf(rig.gemini.requests[2])).toContain('sleep 1');
});
