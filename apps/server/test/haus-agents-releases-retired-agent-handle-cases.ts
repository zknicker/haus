import { expect, test } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { computerB, suiteState } from './haus-agents.fixture.ts';

export function registerReleasesRetiredAgentHandleCases() {
    test('releases a retired Agent handle without conflating the replacement identity', async () => {
        const original = await createHomedAgent(suiteState.owner, {
            computerId: computerB,
            displayName: 'Echo',
            handle: 'echo',
            modelId: 'gpt-5.6-terra',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const originalChat = await openCaptainChat(suiteState.owner, {
            agentId: original.agent.id,
            serverId: suiteState.serverId,
        });

        await expect(
            createHomedAgent(suiteState.owner, {
                computerId: computerB,
                displayName: 'Other Echo',
                handle: 'echo',
                modelId: 'gpt-5.6-terra',
                runtimeId: 'codex',
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/already taken/u);

        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: original.agent.id,
            confirmation: original.agent.displayName,
            serverId: suiteState.serverId,
        });

        const replacement = await createHomedAgent(suiteState.owner, {
            computerId: computerB,
            displayName: 'Echo',
            handle: 'echo',
            modelId: 'gpt-5.6-terra',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const replacementChat = await openCaptainChat(suiteState.owner, {
            agentId: replacement.agent.id,
            serverId: suiteState.serverId,
        });

        expect(replacement.agent.id).not.toBe(original.agent.id);
        expect(replacementChat.id).not.toBe(originalChat.id);
        expect(
            await suiteState.owner.trpc.agent.list.query({ serverId: suiteState.serverId })
        ).toEqual([expect.objectContaining({ handle: 'echo', id: replacement.agent.id })]);

        const visibleChatIds = (
            await suiteState.owner.trpc.chat.list.query({ serverId: suiteState.serverId })
        ).map((chat) => chat.id);
        expect(visibleChatIds).toContain(replacementChat.id);
        expect(visibleChatIds).not.toContain(originalChat.id);

        const identities = (await suiteState.harness.sql`
        select id, handle, retired_at
        from agents
        where server_id = ${suiteState.serverId} and lower(handle) = 'echo'
        order by retired_at nulls last
    `) as Array<{ handle: string; id: string; retired_at: Date | null }>;
        expect(identities).toEqual([
            { handle: 'echo', id: original.agent.id, retired_at: expect.any(Date) },
            { handle: 'echo', id: replacement.agent.id, retired_at: null },
        ]);

        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: replacement.agent.id,
            confirmation: replacement.agent.displayName,
            serverId: suiteState.serverId,
        });
    });
}
