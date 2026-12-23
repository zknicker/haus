import { afterEach, expect, test } from 'bun:test';
import * as z from 'zod';
import { cleanups, drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { createPiHarness } from './pi-driver.ts';
import { agentDir, collect, launch } from './pi-faux-run.ts';
import { standInModels } from './provider-stand-in.ts';

afterEach(drainCleanups);

const modelId = 'gpt-6.1-sol';
const requestSchema = z.looseObject({
    input: z.array(z.looseObject({ type: z.string().optional() })),
    previous_response_id: z.string().optional(),
});

const shellCall = {
    arguments: JSON.stringify({ command: ['ls'] }),
    call_id: 'call_1',
    id: 'fc_1',
    name: 'shell',
    status: 'completed',
    type: 'function_call',
};
const answer = {
    content: [{ annotations: [], text: 'Two files.', type: 'output_text' }],
    id: 'msg_1',
    role: 'assistant',
    status: 'completed',
    type: 'message',
};

function socketStandIn(items: readonly Record<string, unknown>[]) {
    const requests: z.infer<typeof requestSchema>[] = [];
    const server = Bun.serve({
        fetch(request, upgrading) {
            return upgrading.upgrade(request)
                ? undefined
                : new Response('sockets only', { status: 400 });
        },
        port: 0,
        websocket: {
            message(socket, data) {
                requests.push(requestSchema.parse(JSON.parse(String(data))));
                const id = `resp_${requests.length}`;
                const item = items[requests.length - 1];
                for (const event of [
                    { response: { id, status: 'in_progress' }, type: 'response.created' },
                    { item, output_index: 0, type: 'response.output_item.added' },
                    { item, output_index: 0, type: 'response.output_item.done' },
                    {
                        response: {
                            id,
                            output: [item],
                            status: 'completed',
                            usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
                        },
                        type: 'response.completed',
                    },
                ]) {
                    socket.send(JSON.stringify(event));
                }
            },
        },
    });
    cleanups.push(() => server.stop(true));
    return { origin: `http://127.0.0.1:${server.port}`, requests };
}

test('the step after a tool call sends ChatGPT only the tool result, not the whole conversation', async () => {
    const standIn = socketStandIn([shellCall, answer]);
    const { connection, opened } = await standInModels(
        { modelId, webSearch: true },
        standIn.origin
    );
    const harness = createPiHarness({ log: () => undefined, maxWarm: 1, models: () => opened });
    cleanups.push(() => harness.close());
    const { run, server } = await startedRun();
    const session = await harness
        .factory({ ...launch(await agentDir(), run.tools, modelId), connection })
        .openSession({ resumeFrom: undefined, sessionId: 'agt_1-1' });

    const turn = await session.startTurn({ prompt: 'What is here?', signal: live() });
    const events = collect(turn.events);
    await server.frame('invocation-request');
    server.answer({
        exitCode: 0,
        outcome: 'completed',
        output: { kind: 'text', text: 'a.txt\nb.txt' },
        runId: 'run_1',
        seq: 0,
        toolCallId: 'call_1|fc_1',
    });

    expect((await events).text).toBe('Two files.');
    expect(standIn.requests).toHaveLength(2);
    expect(standIn.requests[1]?.previous_response_id).toBe('resp_1');
    expect(standIn.requests[1]?.input.map((item) => item.type)).toEqual(['function_call_output']);
});
