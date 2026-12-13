import { expect, test } from 'bun:test';
import { subscribeToAgentLifecycle } from '../src/agent-delivery/lifecycle.ts';
import { mintRunner, agentSend, suiteState } from './haus-agent-run.fixture.ts';

export function registerChatMentionOptionsExposeCases() {
    test('chat mention options expose the DM Agent, active humans, visible channels, and skills', async () => {
        const result = await suiteState.owner.trpc.chat.mentionOptions.query({
            agentIds: [suiteState.agentId],
            chatId: suiteState.captainChatId,
            serverId: suiteState.serverId,
        });

        expect(result.options).toEqual([
            expect.objectContaining({
                id: `agent://${suiteState.agentId}`,
                kind: 'agent',
                label: 'Sage',
            }),
            expect.objectContaining({
                id: expect.stringMatching(/^user:\/\/usr_/u),
                kind: 'user',
                label: 'Ada',
            }),
            expect.objectContaining({
                id: expect.stringMatching(/^chat:\/\/cht_/u),
                insertText: '#all',
                kind: 'chat',
                label: 'all',
                sourceLabel: 'Channels',
            }),
            expect.objectContaining({
                id: expect.stringMatching(/^chat:\/\/cht_/u),
                insertText: '#captains',
                kind: 'chat',
                label: 'captains',
                sourceLabel: 'Channels',
            }),
            expect.objectContaining({
                id: 'skill://agent-browser',
                insertText: 'agent-browser',
                kind: 'skill',
                label: 'agent-browser',
                metadata: { description: 'Drive a browser.' },
            }),
        ]);
    });

    test('mints a scoped runner credential and records a durable Agent-authored message', async () => {
        const minted = await mintRunner({ chatId: suiteState.captainChatId, runId: 'run_send_1' });
        expect(minted.runnerToken).toMatch(/^grtr_/u);
        const lifecycleController = new AbortController();
        const lifecycle = subscribeToAgentLifecycle(lifecycleController.signal)[
            Symbol.asyncIterator
        ]();
        const sending = lifecycle.next();

        const sent = await agentSend(minted.runnerToken, {
            compositionId: 'cmp_send_1',
            content: 'Hello from the Agent.',
            nonce: 'agent_nonce_1',
            target: 'captain:@sage',
        });
        expect(sent.status).toBe(200);
        expect(sent.body.message).toMatchObject({
            chat_id: suiteState.captainChatId,
            content: 'Hello from the Agent.',
            sender: { handle: 'sage', type: 'agent' },
        });
        expect(await sending).toMatchObject({
            done: false,
            value: {
                agentId: suiteState.agentId,
                chatId: suiteState.captainChatId,
                compositionId: 'cmp_send_1',
                phase: 'sending',
                runId: 'run_send_1',
                text: 'Hello from the Agent.',
            },
        });
        expect(await lifecycle.next()).toMatchObject({
            done: false,
            value: {
                agentId: suiteState.agentId,
                chatId: suiteState.captainChatId,
                phase: 'working',
                runId: 'run_send_1',
            },
        });
        lifecycleController.abort();

        const rows = (await suiteState.harness.sql`
        select author_agent_id, author_user_id, content, run_id, session_generation
        from chat_messages
        where server_id = ${suiteState.serverId} and chat_id = ${suiteState.captainChatId} and nonce = 'agent_nonce_1'
    `) as {
            author_agent_id: string;
            author_user_id: string | null;
            content: string;
            run_id: string | null;
            session_generation: number | null;
        }[];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            author_agent_id: suiteState.agentId,
            author_user_id: null,
            content: 'Hello from the Agent.',
            run_id: 'run_send_1',
            session_generation: 1,
        });

        const again = await agentSend(minted.runnerToken, {
            content: 'Hello from the Agent.',
            nonce: 'agent_nonce_1',
            target: 'captain:@sage',
        });
        expect(again.body.message?.id).toBe(sent.body.message?.id);
        const dupCount = (await suiteState.harness.sql`
        select count(*)::int as n from chat_messages
        where server_id = ${suiteState.serverId} and chat_id = ${suiteState.captainChatId} and nonce = 'agent_nonce_1'
    `) as { n: number }[];
        expect(dupCount[0]?.n).toBe(1);

        const page = await suiteState.owner.trpc.chat.messages.query({
            chatId: suiteState.captainChatId,
            serverId: suiteState.serverId,
        });
        const agentMessage = page.messages.find((message) => message.nonce === 'agent_nonce_1');
        expect(agentMessage).toMatchObject({
            author: { agentId: suiteState.agentId, kind: 'agent' },
            runId: 'run_send_1',
            sessionGeneration: 1,
        });
    });

    test('Agent sends remove terminal whitespace while preserving leading and internal whitespace', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_send_whitespace_1',
        });
        const sent = await agentSend(minted.runnerToken, {
            content: '  Leading indentation\n\n    internal code  \n\nFinal line \t\n',
            nonce: 'agent_send_whitespace_1',
            target: 'captain:@sage',
        });

        expect(sent).toMatchObject({
            body: {
                message: {
                    content: '  Leading indentation\n\n    internal code  \n\nFinal line',
                },
                state: 'sent',
            },
            status: 200,
        });
        const rows = (await suiteState.harness.sql`
        select content from chat_messages
        where server_id = ${suiteState.serverId} and chat_id = ${suiteState.captainChatId} and nonce = 'agent_send_whitespace_1'
    `) as { content: string }[];
        expect(rows).toEqual([
            { content: '  Leading indentation\n\n    internal code  \n\nFinal line' },
        ]);
    });
}
