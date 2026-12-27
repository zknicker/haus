import { expect, test } from 'bun:test';
import { addClaimPeer, addClaimAgent, suiteState } from './haus-claims.fixture.ts';
import { createHausClient } from './haus-client.ts';
import { createTestServer } from './server.fixture.ts';

export function registerMapsCaseInsensitiveTaskCases() {
    test('maps a case-insensitive task-label rename collision to a conflict', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Label Rename',
            slug: 'task-label-rename',
        });
        const backend = await suiteState.owner.trpc.taskLabel.create.mutate({
            name: 'Backend',
            serverId: server.id,
        });
        await suiteState.owner.trpc.taskLabel.create.mutate({ name: 'Bug', serverId: server.id });

        await expect(
            suiteState.owner.trpc.taskLabel.update.mutate({
                labelId: backend.label?.id as string,
                name: 'bug',
                serverId: server.id,
            })
        ).rejects.toThrow(/already exists/i);
    });

    test('denies claim reads and writes after Server membership is revoked', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Revocation',
            slug: 'claim-revocation',
        });
        const peer = await addClaimPeer(server.id, server.channels[0].id);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: server.channels[0].id,
            content: 'Remain private after revocation',
            nonce: 'claim-revoked-member',
            serverId: server.id,
        });

        await suiteState.harness.sql`
        update server_memberships set revoked_at = now()
        where server_id = ${server.id} and user_id = ${peer.userId}
    `;

        await expect(peer.client.trpc.claim.list.query({ serverId: server.id })).rejects.toThrow(
            /not a member/i
        );
        await expect(
            peer.client.trpc.claim.update.mutate({
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                patch: { status: 'closed' },
                serverId: server.id,
            })
        ).rejects.toThrow(/not a member/i);
        peer.client.close();
    });

    test('does not resolve a claim message through a different Server tenant', async () => {
        const firstServer = await createTestServer(suiteState.owner, {
            displayName: 'Claim Tenant One',
            slug: 'claim-tenant-one',
        });
        const secondServer = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Claim Tenant Two',
            slug: 'claim-tenant-two',
        });
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: firstServer.channels[0].id,
            content: 'Stay in the first Server',
            nonce: 'claim-cross-server',
            serverId: firstServer.id,
        });

        await expect(
            suiteState.owner.trpc.claim.promote.mutate({
                messageId: created.claim.messageId,
                serverId: secondServer.id,
            })
        ).rejects.toThrow(/no claimable message/i);
        await expect(
            suiteState.owner.trpc.claim.update.mutate({
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                patch: { status: 'closed' },
                serverId: secondServer.id,
            })
        ).rejects.toThrow(/no claim exists/i);
        const crossServer = await suiteState.owner.trpc.claim.list.query({
            serverId: secondServer.id,
        });
        expect(crossServer).toEqual({ backgroundCount: 0, claims: [] });
    });

    test('recovers claim state after a Server restart', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Recovery',
            slug: 'claim-recovery',
        });
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: server.channels[0].id,
            content: 'Survive the Server restart',
            nonce: 'claim-recovery',
            serverId: server.id,
        });
        const claimed = await suiteState.owner.trpc.claim.update.mutate({
            expectedVersion: created.claim.version,
            messageId: created.claim.messageId,
            patch: { status: 'closed' },
            serverId: server.id,
        });

        suiteState.owner.close();
        await suiteState.harness.restart();
        suiteState.owner = createHausClient(
            suiteState.harness,
            await suiteState.harness.humans.mintSessionToken('user_claim_owner')
        );

        const recovered = await suiteState.owner.trpc.claim.list.query({ serverId: server.id });
        expect(recovered.claims).toMatchObject([
            {
                claim: {
                    messageId: created.claim.messageId,
                    status: 'closed',
                    version: claimed.claim.version,
                },
            },
        ]);
    });

    test('assigns a claim to an Agent, wakes it with typed work, and writes no message', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Agent Assignment',
            slug: 'claim-agent-assignment',
        });
        const chatId = server.channels[0].id;
        await suiteState.harness.sql`
        update server_memberships set handle = 'claim-owner' where server_id = ${server.id}
    `;
        const agent = await addClaimAgent(server.id, chatId);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId,
            content: 'Hand this to an Agent',
            nonce: 'claim-agent-assignment-message',
            serverId: server.id,
        });

        const assigned = await suiteState.owner.trpc.claim.assign.mutate({
            assignee: { agentId: agent.agentId },
            expectedVersion: created.claim.version,
            messageId: created.claim.messageId,
            serverId: server.id,
        });
        expect(assigned.claim).toMatchObject({
            assigneeAgentId: agent.agentId,
            claimedAt: null,
            status: 'todo',
        });

        const readFollows = async () =>
            (await suiteState.harness.sql`
            select followed from agent_message_follows
            where server_id = ${server.id}
              and agent_id = ${agent.agentId}
              and root_message_id = ${created.claim.messageId}
        `) as { followed: boolean }[];
        expect([...(await readFollows())].map((row) => row.followed)).toEqual([true]);

        const deliveries = (await suiteState.harness.sql`
        select content, dedupe_key, mentioned, source from agent_inbox
        where server_id = ${server.id} and agent_id = ${agent.agentId}
    `) as { content: string; dedupe_key: string; mentioned: boolean; source: string }[];
        expect([...deliveries].filter((row) => row.source === 'claim_assignment')).toEqual([
            {
                content: `[Haus claim assignment claim=#${assigned.claim.number} target=#all assignedBy=@claim-owner] Hand this to an Agent`,
                dedupe_key: `claim-assign:${created.claim.messageId}:${assigned.claim.version}`,
                mentioned: true,
                source: 'claim_assignment',
            },
        ]);

        const authorless = (await suiteState.harness.sql`
        select id from chat_messages
        where server_id = ${server.id}
          and author_user_id is null and author_agent_id is null
    `) as { id: string }[];
        expect(authorless).toEqual([]);
        const history = await suiteState.owner.trpc.chat.messages.query({
            chatId,
            serverId: server.id,
        });
        expect(history.messages.map((message) => message.content)).toEqual([
            'Hand this to an Agent',
        ]);
    });

    test('refuses to assign a claim to a Captain outside its channel', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Agent Outsider',
            slug: 'claim-agent-outsider',
        });
        const outsider = await addClaimAgent(server.id);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: server.channels[0].id,
            content: 'Only a member can own this',
            nonce: 'claim-agent-outsider-message',
            serverId: server.id,
        });

        await expect(
            suiteState.owner.trpc.claim.assign.mutate({
                assignee: { agentId: outsider.agentId },
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                serverId: server.id,
            })
        ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
        await expect(
            suiteState.owner.trpc.claim.assignees.query({
                messageId: created.claim.messageId,
                serverId: server.id,
            })
        ).resolves.toEqual([]);
    });
}
