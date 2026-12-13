import { expect, test } from 'bun:test';
import { hausAgentVersion } from '@haus/api';
import { createHomedAgent } from './agent-home.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { computerA, computerB, foreignComputer, suiteState } from './haus-agents.fixture.ts';

export function registerProvisionsOrdinaryAgentPreCases() {
    test('provisions an ordinary Agent without pre-creating an Owner DM', async () => {
        const created = await createHomedAgent(suiteState.owner, {
            computerId: computerA,
            description: 'Reviews launch copy and records concrete risks.',
            displayName: 'Scout',
            handle: 'scout',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });

        expect(created.agent).toMatchObject({
            avatarUrl: null,
            computerId: computerA,
            description: 'Reviews launch copy and records concrete risks.',
            desiredModelId: 'gpt-5.6-sol',
            desiredRuntimeId: 'codex',
            displayName: 'Scout',
            hausAgent: {
                appliedAt: null,
                appliedVersion: null,
                currentVersion: hausAgentVersion,
                status: 'pending',
            },
            handle: 'scout',
            status: 'pending',
        });
        expect(created.agent).not.toHaveProperty('archetype');
        expect(created.agent).not.toHaveProperty('factoryKind');
        const chats = await suiteState.owner.trpc.chat.list.query({
            serverId: suiteState.serverId,
        });
        const captainChat = chats.find((chat) => chat.peerAgentId === created.agent.id);
        expect(captainChat?.captainChat).toEqual({ member: true, subscribed: true });
        expect(created.agent).toMatchObject({
            captainChatId: captainChat?.id,
            ownerUserId: suiteState.ownerUserId,
        });

        const agents = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });
        expect(agents.map((agent) => agent.handle)).toEqual(['scout']);
        expect(agents[0]).toMatchObject({ avatarUrl: null, handle: 'scout' });
        expect(agents[0]).not.toHaveProperty('archetype');
        expect(agents[0]?.captainChatId).toBe(captainChat?.id ?? '');
        expect(
            await suiteState.owner.trpc.agent.get.query({
                agentId: created.agent.id,
                serverId: suiteState.serverId,
            })
        ).toEqual(agents[0]);
    });

    test('every Captain has exactly one Captain chat', async () => {
        const [agent] = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });
        if (!agent) {
            throw new Error('Expected the provisioned Agent.');
        }

        const [first, retry] = await Promise.all([
            openCaptainChat(suiteState.owner, { agentId: agent.id, serverId: suiteState.serverId }),
            openCaptainChat(suiteState.owner, { agentId: agent.id, serverId: suiteState.serverId }),
        ]);

        expect(retry.id).toBe(first.id);
        expect(
            (await suiteState.owner.trpc.chat.list.query({ serverId: suiteState.serverId })).filter(
                (chat) => chat.peerAgentId === agent.id
            )
        ).toHaveLength(1);
    });

    test('people share one Captain chat, and a send is idempotent by nonce', async () => {
        const created = await createHomedAgent(suiteState.owner, {
            computerId: computerB,
            displayName: 'Relay',
            handle: 'relay',
            modelId: 'gpt-5.6-terra',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const input = {
            agentId: created.agent.id,
            content: 'Send once.',
            nonce: 'captain-chat-retry',
            serverId: suiteState.serverId,
            targetKind: 'captain' as const,
        };
        const [first, retry] = await Promise.all([
            suiteState.owner.trpc.chat.send.mutate(input),
            suiteState.owner.trpc.chat.send.mutate(input),
        ]);

        expect(retry.message.id).toBe(first.message.id);
        expect([first.idempotent, retry.idempotent].sort()).toEqual([false, true]);
        const memberSend = await suiteState.member.trpc.chat.send.mutate({
            agentId: created.agent.id,
            content: 'The same chat, from someone else.',
            nonce: 'captain-chat-member',
            serverId: suiteState.serverId,
            targetKind: 'captain',
        });
        expect(memberSend.message.chatId).toBe(first.message.chatId);
        expect(
            (await suiteState.member.trpc.chat.list.query({ serverId: suiteState.serverId })).find(
                (chat) => chat.id === first.message.chatId
            )?.captainChat
        ).toEqual({ member: true, subscribed: true });
        expect(
            (
                await suiteState.harness.sql`
            select count(*)::int as count from chats
            where server_id = ${suiteState.serverId} and captain_agent_id = ${created.agent.id}
        `
            )[0]?.count
        ).toBe(1);
        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: created.agent.id,
            confirmation: created.agent.displayName,
            serverId: suiteState.serverId,
        });
    });

    test('restricts one-run execution detail to Server Owners and Admins', async () => {
        const [agent] = await suiteState.owner.trpc.agent.list.query({
            serverId: suiteState.serverId,
        });
        if (!agent) {
            throw new Error('Expected the provisioned Agent.');
        }

        const input = { agentId: agent.id, runId: 'run_detail', serverId: suiteState.serverId };
        const outlines = {
            agentId: agent.id,
            runIds: ['run_detail'],
            serverId: suiteState.serverId,
        };
        await expect(suiteState.member.trpc.agent.executionJournal.query(input)).rejects.toThrow(
            /Owner or Admin/i
        );
        await expect(
            suiteState.member.trpc.agent.executionOutlines.query(outlines)
        ).rejects.toThrow(/Owner or Admin/i);
        await expect(
            suiteState.owner.trpc.agent.executionJournal.query(input)
        ).resolves.toMatchObject({
            status: 'missing',
        });
        await expect(
            suiteState.owner.trpc.agent.executionOutlines.query(outlines)
        ).resolves.toEqual({
            outlines: [{ runId: 'run_detail', status: 'missing' }],
        });
    });

    test('fails closed on a runtime or model the runner never offered', async () => {
        await expect(
            createHomedAgent(suiteState.owner, {
                computerId: computerA,
                displayName: 'Ghost',
                handle: 'ghost',
                modelId: 'gpt-9-imaginary',
                runtimeId: 'codex',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/does not offer the model/i);

        await expect(
            createHomedAgent(suiteState.owner, {
                computerId: computerA,
                displayName: 'Ghost',
                handle: 'ghost',
                modelId: 'grok-4.6',
                runtimeId: 'grok-build',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/does not offer the model/i);
    });

    test('fails closed when configuration references another Server’s Computer', async () => {
        await expect(
            createHomedAgent(suiteState.owner, {
                computerId: foreignComputer,
                displayName: 'Ghost',
                handle: 'ghost',
                modelId: 'gpt-5.6-sol',
                runtimeId: 'codex',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/not attached to this Server/i);
    });

    test('only an Owner or Admin can create an Agent', async () => {
        await expect(
            createHomedAgent(suiteState.member, {
                computerId: computerA,
                displayName: 'Nope',
                handle: 'nope',
                modelId: 'gpt-5.6-sol',
                runtimeId: 'codex',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/Owner or Admin/i);
    });
}
