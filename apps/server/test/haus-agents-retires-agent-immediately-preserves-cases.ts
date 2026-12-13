import { expect, test } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { computerA, computerB, suiteState } from './haus-agents.fixture.ts';

export function registerRetiresAgentImmediatelyPreservesCases() {
    test('retires an Agent immediately, preserves authored history, and then permits Computer removal', async () => {
        const [agent] = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });
        const chat = (
            await suiteState.owner.trpc.chat.list.query({ serverId: suiteState.serverId })
        ).find((entry) => entry.peerAgentId === agent.id);
        if (!chat) {
            throw new Error('Expected Agent DM.');
        }

        await suiteState.harness.sql`
        insert into chat_messages (id, server_id, chat_id, author_agent_id, content, nonce, sequence)
        values ('msg_agent_tombstone', ${suiteState.serverId}, ${chat.id}, ${agent.id}, 'Keep this history.', 'tombstone', 1000)
    `;
        await suiteState.harness.sql`
        insert into message_claims (
            server_id, message_id, chat_id, number, status, origin,
            created_by_agent_id, assignee_agent_id, claimed_at
        )
        values (
            ${suiteState.serverId}, 'msg_agent_tombstone', ${chat.id}, 1, 'in_progress', 'composed',
            ${agent.id}, ${agent.id}, now()
        )
    `;

        await expect(
            suiteState.owner.trpc.computer.remove.mutate({
                computerId: computerA,
                confirmation: 'REMOVE',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/Choose a new Machine for/i);
        await expect(
            suiteState.owner.trpc.agent.delete.mutate({
                agentId: agent.id,
                confirmation: 'wrong name',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/Type the Agent name exactly/i);

        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: agent.id,
            confirmation: agent.displayName,
            serverId: suiteState.serverId,
        });

        expect(
            await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId })
        ).toEqual([]);
        const retired = (await suiteState.harness.sql`
        select computer_id, retired_at from agents where id = ${agent.id}
    `) as { computer_id: string | null; retired_at: Date | null }[];
        expect(retired[0]).toMatchObject({ computer_id: computerA });
        expect(retired[0]?.retired_at).toBeTruthy();
        const history = (await suiteState.harness.sql`
        select author_agent_id, content from chat_messages where id = 'msg_agent_tombstone'
    `) as { author_agent_id: string; content: string }[];
        expect(history).toEqual([{ author_agent_id: agent.id, content: 'Keep this history.' }]);
        const transcript = await suiteState.owner.trpc.chat.messages.query({
            chatId: chat.id,
            limit: 50,
            serverId: suiteState.serverId,
        });
        expect(
            transcript.messages.find((message) => message.id === 'msg_agent_tombstone')
        ).toMatchObject({
            author: {
                agentId: agent.id,
                kind: 'agent',
                profile: {
                    avatarUrl: agent.avatarUrl,
                    deleted: true,
                    description: agent.description,
                    displayName: agent.displayName,
                },
            },
        });
        const released = (await suiteState.harness.sql`
        select assignee_agent_id, claimed_at, version
        from message_claims
        where server_id = ${suiteState.serverId} and message_id = 'msg_agent_tombstone'
    `) as Array<{
            assignee_agent_id: string | null;
            claimed_at: Date | null;
            version: number;
        }>;
        expect(released).toEqual([{ assignee_agent_id: null, claimed_at: null, version: 2 }]);

        await suiteState.owner.trpc.computer.remove.mutate({
            computerId: computerA,
            confirmation: 'REMOVE',
            serverId: suiteState.serverId,
        });
        const gone = (await suiteState.harness
            .sql`select id from computers where id = ${computerA}`) as {
            id: string;
        }[];
        expect(gone).toEqual([]);
        const detachedTombstone = (await suiteState.harness.sql`
        select computer_id from agents where id = ${agent.id}
    `) as { computer_id: string | null }[];
        expect(detachedTombstone).toEqual([{ computer_id: null }]);
    });

    test('hides a retired Agent DM, preserves its transcript, and rejects new sends', async () => {
        const created = await createHomedAgent(suiteState.owner, {
            computerId: computerB,
            displayName: 'Fen',
            handle: 'fen',
            modelId: 'gpt-5.6-terra',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const captainChatId = (
            await openCaptainChat(suiteState.owner, {
                agentId: created.agent.id,
                serverId: suiteState.serverId,
            })
        ).id;

        await suiteState.owner.trpc.chat.send.mutate({
            chatId: captainChatId,
            content: 'Hello Fen',
            nonce: crypto.randomUUID(),
            serverId: suiteState.serverId,
        });
        const armed = (await suiteState.harness.sql`
        select agent_id from agent_delivery where agent_id = ${created.agent.id}
    `) as { agent_id: string }[];
        expect(armed).toEqual([{ agent_id: created.agent.id }]);

        const update = Promise.withResolvers<void>();
        const started = Promise.withResolvers<void>();
        const subscription = suiteState.member.trpc.agent.onUpdated.subscribe(
            { serverId: suiteState.serverId },
            {
                onData: () => update.resolve(),
                onError: (error) => update.reject(error),
                onStarted: () => started.resolve(),
            }
        );
        await started.promise;

        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: created.agent.id,
            confirmation: 'Fen',
            serverId: suiteState.serverId,
        });
        await update.promise;
        subscription.unsubscribe();

        expect(
            await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId })
        ).toEqual([]);
        const listed = (
            await suiteState.owner.trpc.chat.list.query({ serverId: suiteState.serverId })
        ).find((chat) => chat.id === captainChatId);
        expect(listed).toBeUndefined();
        const transcript = await suiteState.owner.trpc.chat.messages.query({
            chatId: captainChatId,
            limit: 50,
            serverId: suiteState.serverId,
        });
        expect(transcript.messages).toContainEqual(
            expect.objectContaining({ content: 'Hello Fen' })
        );

        await expect(
            suiteState.owner.trpc.chat.send.mutate({
                chatId: captainChatId,
                content: 'Still there?',
                nonce: crypto.randomUUID(),
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/retired/u);
        await expect(
            suiteState.owner.trpc.claim.create.mutate({
                chatId: captainChatId,
                content: 'Claim the retired Agent',
                nonce: crypto.randomUUID(),
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/retired/u);
        const delivery = await suiteState.harness.sql`
        select agent_id from agent_delivery where agent_id = ${created.agent.id}
    `;
        const pending = await suiteState.harness.sql`
        select id from agent_inbox where agent_id = ${created.agent.id}
    `;
        expect(delivery).toEqual([]);
        expect(pending).toEqual([]);
        const stored = (await suiteState.harness.sql`
        select content from chat_messages
        where chat_id = ${captainChatId} and author_user_id = ${suiteState.ownerUserId}
          and content in ('Still there?', 'Claim the retired Agent')
    `) as { content: string }[];
        expect(stored).toEqual([]);
    });
}
