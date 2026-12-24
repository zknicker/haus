import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live, serverStandIn, startedRun } from '../runner-test-server.ts';
import { createTaskTextPosts } from './task-text-posts.ts';

afterEach(drainCleanups);

const target = 'task:k3mq7xta';
const sendPath = '/api/agent/messages/send';

function chat() {
    const posted: { content: string; nonce: string; spoken?: boolean }[] = [];
    const routes = {
        [sendPath]: (body: unknown) => {
            const message = body as (typeof posted)[number];
            posted.push(message);
            return Response.json({
                message: { chat_id: 'cht_task', content: message.content },
                recentUnread: [],
                state: 'sent',
            });
        },
    };
    return { posted, routes };
}

const command = (body: string) => ({
    command: `haus message send --target ${target} <<'HAUSMSG'\n${body}\nHAUSMSG`,
});

test('text a Task writes is posted to its chat and counts as what the run said', async () => {
    const { posted, routes } = chat();
    const { run } = await startedRun(routes);

    await run.tools.postText('block-1', { target, text: 'Reading the script.' }, live());

    expect(posted).toMatchObject([
        { content: 'Reading the script.', nonce: 'run_1:block-1', spoken: true },
    ]);
    expect(await run.tools.settle()).toMatchObject({
        sendCount: 1,
        sends: [{ chatId: 'cht_task', done: false }],
    });
});

test('words a haus command posted are not posted again as text', async () => {
    const { posted, routes } = chat();
    const { run } = await startedRun(routes);

    await run.tools.bash('toolu_1', command('The export works.'), live());
    await run.tools.postText('block-1', { target, text: 'The export works.' }, live());

    expect(posted.map((message) => message.content.trim())).toEqual(['The export works.']);
});

test('a haus command cannot repeat words the text already posted', async () => {
    const { posted, routes } = chat();
    const { run } = await startedRun(routes);

    await run.tools.postText('block-1', { target, text: 'The export works.' }, live());
    const repeated = await run.tools.bash('toolu_1', command('The export works.'), live());

    expect(repeated.isError).toBe(true);
    expect(JSON.stringify(repeated.content)).toContain('already in the chat');
    expect(posted).toHaveLength(1);
});

test('a post the Server missed goes again under the same nonce, and a refusal does not', async () => {
    const nonces: string[] = [];
    let status = 503;
    const server = serverStandIn({
        [sendPath]: (body) => {
            nonces.push((body as { nonce: string }).nonce);
            return Response.json({ message: 'The Task is archived.' }, { status });
        },
    });
    const posts = createTaskTextPosts({
        authority: {
            agentId: 'agt_1',
            runCredential: 'grtr_test',
            runId: 'run_1',
            serverUrl: server.url,
        },
        delaysMs: [0],
    });
    const post = (textId: string) => posts.post(textId, { target, text: textId }, live());

    await expect(post('block-1')).rejects.toThrow('The Task is archived.');
    status = 409;
    await expect(post('block-2')).rejects.toThrow('The Task is archived.');

    expect(nonces).toEqual(['run_1:block-1', 'run_1:block-1', 'run_1:block-2']);
});
