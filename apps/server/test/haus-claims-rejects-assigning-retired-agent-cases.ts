import { expect, test } from 'bun:test';
import { addClaimAgent, suiteState } from './haus-claims.fixture.ts';
import { createTestServer } from './server.fixture.ts';

export function registerRejectsAssigningRetiredAgentCases() {
    test('rejects assigning a retired Agent', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Agent Retired',
            slug: 'claim-agent-retired',
        });
        const chatId = server.channels[0].id;
        const agent = await addClaimAgent(server.id, chatId);
        await suiteState.harness.sql`
        update agents set retired_at = now()
        where server_id = ${server.id} and id = ${agent.agentId}
    `;
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId,
            content: 'A retired Agent will never wake',
            nonce: 'claim-agent-retired-message',
            serverId: server.id,
        });

        await expect(
            suiteState.owner.trpc.claim.assign.mutate({
                assignee: { agentId: agent.agentId },
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                serverId: server.id,
            })
        ).rejects.toThrow(/active Agent/iu);
    });
}
