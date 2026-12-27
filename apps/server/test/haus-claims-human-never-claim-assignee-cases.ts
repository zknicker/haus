import { expect, test } from 'bun:test';
import { addClaimPeer, addClaimAgent, suiteState } from './haus-claims.fixture.ts';
import { createTestServer } from './server.fixture.ts';

export function registerHumanNeverClaimAssigneeCases() {
    test('a human is never a claim assignee', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Human Assignee',
            slug: 'claim-human-assignee',
        });
        const chatId = server.channels[0].id;
        const peer = await addClaimPeer(server.id, chatId);
        const agent = await addClaimAgent(server.id, chatId);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId,
            content: 'Only Agents hold claims',
            nonce: 'claim-human-assignee',
            serverId: server.id,
        });

        await expect(
            suiteState.owner.trpc.claim.create.mutate({
                assigneeUserId: peer.userId,
                chatId,
                content: 'Reserve this for a human',
                nonce: 'claim-human-assignee-create',
                serverId: server.id,
            } as never)
        ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
        await expect(
            suiteState.owner.trpc.claim.assign.mutate({
                assignee: { kind: 'human', userId: peer.userId },
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                serverId: server.id,
            } as never)
        ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
        await expect(
            suiteState.owner.trpc.claim.assign.mutate({
                assignee: { agentId: peer.userId },
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                serverId: server.id,
            })
        ).rejects.toThrow(/active Agent/iu);

        await expect(
            peer.client.trpc.claim.assignees.query({
                messageId: created.claim.messageId,
                serverId: server.id,
            })
        ).resolves.toEqual([
            { agentId: agent.agentId, avatarUrl: null, displayName: 'Ada', handle: agent.handle },
        ]);
        peer.client.close();
    });

    test('any Server member assigns an Agent in the channel, and an owner unassigns without moving status', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Assignment',
            slug: 'claim-assignment',
        });
        const chatId = server.channels[0].id;
        const peer = await addClaimPeer(server.id, chatId);
        const agent = await addClaimAgent(server.id, chatId);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId,
            content: 'Reserve this claim',
            nonce: 'claim-assignment-message',
            serverId: server.id,
        });
        const started = await suiteState.owner.trpc.claim.update.mutate({
            expectedVersion: created.claim.version,
            messageId: created.claim.messageId,
            patch: { status: 'in_review' },
            serverId: server.id,
        });

        const assigned = await peer.client.trpc.claim.assign.mutate({
            assignee: { agentId: agent.agentId },
            expectedVersion: started.claim.version,
            messageId: created.claim.messageId,
            serverId: server.id,
        });
        expect(assigned.claim).toMatchObject({
            assigneeAgentId: agent.agentId,
            claimedAt: null,
            status: 'in_review',
            version: 3,
        });

        const unassigned = await suiteState.owner.trpc.claim.assign.mutate({
            assignee: null,
            expectedVersion: assigned.claim.version,
            messageId: created.claim.messageId,
            serverId: server.id,
        });
        expect(unassigned.claim).toMatchObject({
            assigneeAgentId: null,
            claimedAt: null,
            status: 'in_review',
            version: 4,
        });
        peer.client.close();
    });

    test('serializes competing Agent assignments at one expected claim version', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Reservation Race',
            slug: 'claim-reservation-race',
        });
        const chatId = server.channels[0].id;
        const first = await addClaimAgent(server.id, chatId);
        const second = await addClaimAgent(server.id, chatId);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId,
            content: 'Reserve for exactly one Agent',
            nonce: 'claim-reservation-race',
            serverId: server.id,
        });

        const reservations = await Promise.allSettled(
            [first, second].map((agent) =>
                suiteState.owner.trpc.claim.assign.mutate({
                    assignee: { agentId: agent.agentId },
                    expectedVersion: created.claim.version,
                    messageId: created.claim.messageId,
                    serverId: server.id,
                })
            )
        );

        expect(reservations.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        expect(reservations.filter((result) => result.status === 'rejected')).toHaveLength(1);
        const [reserved] = (await suiteState.owner.trpc.claim.list.query({ serverId: server.id }))
            .claims;
        expect([first.agentId, second.agentId]).toContain(reserved.claim.assigneeAgentId);
        expect(reserved.claim.version).toBe(2);
    });

    test('updates status with expected versions', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Metadata',
            slug: 'claim-metadata',
        });
        const chatId = server.channels[0].id;
        const peer = await addClaimPeer(server.id, chatId);
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId,
            content: 'Review claim metadata',
            nonce: 'claim-metadata-message',
            serverId: server.id,
        });

        const updated = await peer.client.trpc.claim.update.mutate({
            expectedVersion: created.claim.version,
            messageId: created.claim.messageId,
            patch: { status: 'in_review' },
            serverId: server.id,
        });
        expect(updated.claim).toMatchObject({ status: 'in_review', version: 2 });
        await expect(
            suiteState.owner.trpc.claim.update.mutate({
                expectedVersion: created.claim.version,
                messageId: created.claim.messageId,
                patch: { status: 'done' },
                serverId: server.id,
            })
        ).rejects.toThrow(/changed|refresh/i);
        peer.client.close();
    });

    test('keeps task-label management Server-scoped and admin-controlled', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Labels',
            slug: 'task-labels',
        });
        const peer = await addClaimPeer(server.id, server.channels[0].id);
        const created = await peer.client.trpc.taskLabel.create.mutate({
            name: 'needs-review',
            serverId: server.id,
        });

        await expect(
            peer.client.trpc.taskLabel.update.mutate({
                color: 'purple',
                labelId: created.label?.id as string,
                serverId: server.id,
            })
        ).rejects.toThrow(/admin|owner/i);
        const renamed = await suiteState.owner.trpc.taskLabel.update.mutate({
            color: 'purple',
            labelId: created.label?.id as string,
            name: 'review',
            serverId: server.id,
        });
        expect(renamed.label).toMatchObject({ color: 'purple', name: 'review' });
        await suiteState.owner.trpc.taskLabel.delete.mutate({
            labelId: created.label?.id as string,
            serverId: server.id,
        });
        await expect(
            suiteState.owner.trpc.taskLabel.list.query({ serverId: server.id })
        ).resolves.toEqual([]);
        peer.client.close();
    });

    test('concurrent task-label creation converges on one Server label', async () => {
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Claim Label Race',
            slug: 'task-label-race',
        });

        const labels = await Promise.all([
            suiteState.owner.trpc.taskLabel.create.mutate({ name: 'Backend', serverId: server.id }),
            suiteState.owner.trpc.taskLabel.create.mutate({ name: 'backend', serverId: server.id }),
        ]);

        expect(labels[0]?.label?.id).toBe(labels[1]?.label?.id);
        await expect(
            suiteState.owner.trpc.taskLabel.list.query({ serverId: server.id })
        ).resolves.toHaveLength(1);
    });
}
