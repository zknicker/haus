import { expect, test } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import {
    attachComputer,
    connectComputer,
    invocationRequest,
    startInvocationHarness,
} from './agent-invocations.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { createHausClient } from './haus-client.ts';
import { connectRunner, frameOfType, testRunnerToken } from './runner.fixture.ts';

test('a person can share a Haus browser for their message without attaching a Computer', async () => {
    const setup = await startInvocationHarness({ slug: 'browser-only' });
    const { agentId, serverId, owner, harness } = setup;
    const subject = { agentId, serverId };
    const runner = connectRunner(harness, testRunnerToken);
    await runner.next(frameOfType('runner-hello-accepted'));
    const ready = Promise.withResolvers<{ browserId: string; profile: string }>();
    const request = Promise.withResolvers<{ args: string[]; invocationId: string }>();
    const share = owner.trpc.browser.hostBrowser.subscribe(subject, {
        onData(data) {
            if (data.kind === 'ready') {
                ready.resolve(data);
            }
            if (data.kind === 'invoke') {
                request.resolve(data);
            }
        },
        onError: ready.reject,
    });
    try {
        const { browserId, profile } = await ready.promise;
        expect(await owner.trpc.browser.profiles.query({ serverId })).toContain(profile);
        const chatId = (await openCaptainChat(owner, subject)).id;
        await owner.trpc.chat.send.mutate({
            chatId,
            content: 'Open a page',
            nonce: 'browser_page',
            serverId,
        });
        const runId = 'run_own_browser';
        await harness.sql`insert into agent_run_triggers (server_id, agent_id, run_id, chat_id, source, work_id)
 select server_id, ${agentId}, ${runId}, chat_id, 'human', id from chat_messages where chat_id=${chatId} and nonce='browser_page'`;
        const args = ['open', 'https://example.com'];
        const send = (id: string, computer?: string, command = args) =>
            runner.send({
                ...invocationRequest(agentId, runId, id),
                computer,
                operation: { kind: 'browser', args: command },
            });
        const result = (toolCallId: string) =>
            runner.next(frameOfType('invocation-result', { toolCallId }));
        runner.send({
            ...invocationRequest(agentId, 'run_without_message', 'unrelated'),
            computer: 'Haus browser',
            operation: { kind: 'browser', args },
        });
        expect(await result('unrelated')).toMatchObject({ outcome: 'offline' });
        send('inventory', undefined, ['browsers']);
        expect(await result('inventory')).toMatchObject({
            outcome: 'completed',
            output: { text: expect.stringContaining('"Haus browser":"available"') },
        });
        send('background');
        expect(await result('background')).toMatchObject({ outcome: 'offline' });
        send('local', undefined, ['show', 'https://example.com']);
        const { invocationId, args: seen } = await request.promise;
        expect(seen).toEqual(args);
        const answer = {
            browserId,
            invocationId,
            outcome: 'completed' as const,
            text: 'Test site',
        };
        const otherSession = createHausClient(
            harness,
            await harness.humans.mintSessionToken('user_browser-only', { newSession: true })
        );
        try {
            expect(await otherSession.trpc.browser.answerBrowser.mutate(answer)).toBe(false);
        } finally {
            otherSession.close();
        }
        expect(await owner.trpc.browser.answerBrowser.mutate(answer)).toBe(true);
        expect(await result('local')).toMatchObject({
            outcome: 'completed',
            output: { text: 'Haus browser\nTest site' },
        });
        expect(await owner.trpc.browser.answerBrowser.mutate(answer)).toBe(false);
        runner.send(invocationRequest(agentId, runId, 'shell'));
        expect(await result('shell')).toMatchObject({ outcome: 'offline' });

        const next = Promise.withResolvers<string>();
        const again = owner.trpc.browser.hostBrowser.subscribe(subject, {
            onData: (data) => {
                if (data.kind === 'ready') {
                    next.resolve(data.profile);
                }
            },
        });
        expect(await next.promise).toBe(profile);
        send('closed', 'Haus browser', ['snapshot']);
        expect(await result('closed')).toMatchObject({ outcome: 'offline' });
        send('retry', undefined, ['read']);
        expect(await result('retry')).toMatchObject({ outcome: 'offline' });
        again.unsubscribe();
        send('explicit', setup.computerId);
        expect(await result('explicit')).toMatchObject({ outcome: 'offline' });
    } finally {
        share.unsubscribe();
        runner.close();
        await setup.close();
    }
});

test('a protected domain stays on its device and never falls back to another Chrome', async () => {
    const setup = await startInvocationHarness({ slug: 'browser-route-pin' });
    const { agentId, serverId, owner, harness } = setup;
    const runner = connectRunner(harness, testRunnerToken);
    await runner.next(frameOfType('runner-hello-accepted'));
    let home: Awaited<ReturnType<typeof connectComputer>> | undefined;
    const other = 'cmp_different0000000';
    const credential = await attachComputer(setup, { id: other, name: 'Office' });
    await harness.sql`update computers set agent_access_scope='shared' where id=${other}`;
    const subject = { serverId };
    try {
        await expect(
            owner.trpc.browser.setSite.mutate({
                serverId,
                computerId: 'cmp_nonexistent00000',
                domain: 'example.org',
                previous: null,
            })
        ).rejects.toMatchObject({ data: { code: 'NOT_FOUND' } });
        await owner.trpc.browser.setSite.mutate({
            ...subject,
            computerId: other,
            domain: 'Etsy.com',
            previous: null,
        });
        expect(await owner.trpc.browser.listSites.query(subject)).toEqual([
            { computerId: other, domain: 'etsy.com' },
        ]);
        const { agent } = await createHomedAgent(owner, {
            computerId: setup.computerId,
            serverId,
            displayName: 'Second',
            handle: 'second',
            runtimeId: 'codex',
            modelId: 'gpt-5.6-sol',
        });
        runner.send({
            ...invocationRequest(agent.id, 'run_second', 'inventory2'),
            operation: { kind: 'browser', args: ['browsers'] },
        });
        expect(
            await runner.next(frameOfType('invocation-result', { toolCallId: 'inventory2' }))
        ).toMatchObject({
            output: {
                text: expect.stringContaining(
                    '"restrictions":[{"domain":"etsy.com","computer":"' + other + '"}'
                ),
            },
        });
        home = await connectComputer(harness, setup.computerCredential);
        const send = async (toolCallId: string, computer?: string) => {
            runner.send({
                ...invocationRequest(agentId, 'run_pin', toolCallId),
                computer,
                operation: { kind: 'browser', args: ['open', 'https://shop.etsy.com./listing'] },
            });
            return runner.next(frameOfType('invocation-result', { toolCallId }));
        };
        expect(await send('protected')).toMatchObject({ outcome: 'offline' });
        runner.send({
            ...invocationRequest(agentId, 'run_pin', 'with_port'),
            operation: { kind: 'browser', args: ['tab', 'new', 'shop.etsy.com:443/listing'] },
        });
        expect(
            await runner.next(frameOfType('invocation-result', { toolCallId: 'with_port' }))
        ).toMatchObject({ outcome: 'offline' });
        expect(await send('wrong', setup.computerId)).toMatchObject({
            outcome: 'failed',
            output: { text: expect.stringContaining('site restrictions') },
        });
        expect(await send('override', 'Haus browser')).toMatchObject({ outcome: 'offline' });
        const assigned = await connectComputer(harness, credential);
        try {
            await owner.trpc.browser.setSite.mutate({
                serverId,
                domain: 'example.net',
                computerId: setup.computerId,
                previous: null,
            });
            expect(await assigned.next(frameOfType('browser-policy'))).toMatchObject({
                blockedDomains: ['example.net'],
            });
            runner.send({
                ...invocationRequest(agentId, 'run_pin', 'online'),
                operation: { kind: 'browser', args: ['show', 'https://shop.etsy.com/'] },
            });
            const sent = await assigned.next(frameOfType('invoke', { runId: 'run_pin' }));
            expect(sent).toMatchObject({
                operation: { kind: 'browser', args: ['open', 'https://shop.etsy.com/'] },
            });
        } finally {
            assigned.close();
        }
        expect(home.frames.some((frame) => frame.type === 'invoke')).toBe(false);
        for (const [runId, url] of [
            ['other_site', 'https://example.net'],
            ['unrestricted', 'https://notetsy.com'],
        ] as const) {
            runner.send({
                ...invocationRequest(agentId, runId, runId),
                operation: { kind: 'browser', args: ['open', url] },
            });
            await home.next(frameOfType('invoke', { runId }));
        }
        expect(home.frames).toContainEqual({
            type: 'browser-policy',
            blockedDomains: ['etsy.com'],
        });
        await owner.trpc.browser.setSite.mutate({
            serverId,
            domain: 'etsy.com',
            computerId: setup.computerId,
            previous: other,
        });
        await expect(
            owner.trpc.browser.setSite.mutate({
                serverId,
                domain: 'etsy.com',
                computerId: null,
                previous: other,
            })
        ).rejects.toMatchObject({ data: { code: 'CONFLICT' } });
        expect(
            await owner.trpc.browser.setSite.mutate({
                serverId,
                domain: 'etsy.com',
                computerId: null,
                previous: setup.computerId,
            })
        ).toEqual([{ domain: 'example.net', computerId: setup.computerId }]);
    } finally {
        home?.close();
        runner.close();
        await setup.close();
    }
});
