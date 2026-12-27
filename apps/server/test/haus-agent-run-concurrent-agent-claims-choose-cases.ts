import { expect, test } from 'bun:test';
import { recordExactMessagesServed } from '../src/agent-delivery/cursors.ts';
import { createHomedAgent } from './agent-home.fixture.ts';
import { joinTestChannel } from './channel.fixture.ts';
import {
    computerId,
    mintRunner,
    agentGet,
    agentPost,
    suiteState,
} from './haus-agent-run.fixture.ts';

export function registerConcurrentAgentClaimsChooseCases() {
    test('concurrent Agent claims choose one owner and the losing Agent cannot proceed', async () => {
        const channelId = 'cht_concurrentclaim';
        await suiteState.harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${channelId}, ${suiteState.serverId}, 'channel', 'concurrent-claim')
    `;
        await suiteState.harness.sql`
        insert into channel_members (server_id, chat_id, user_id)
        values (${suiteState.serverId}, ${channelId}, ${suiteState.ownerUserId})
    `;
        const peer = await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Rival',
            handle: 'rival',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        await joinTestChannel(suiteState.harness.sql, {
            agentIds: [suiteState.agentId, peer.agent.id],
            chatId: channelId,
            serverId: suiteState.serverId,
        });
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: channelId,
            content: 'Exactly one Agent may own this work.',
            nonce: 'concurrent_agent_claim',
            serverId: suiteState.serverId,
        });
        const [coveRunner, rivalRunner] = await Promise.all([
            mintRunner({ chatId: channelId, runId: 'run_concurrent_cove' }),
            mintRunner({
                agentId: peer.agent.id,
                chatId: channelId,
                runId: 'run_concurrent_rival',
            }),
        ]);
        const claimBody = {
            numbers: [created.claim.number],
            target: '#concurrent-claim',
        };
        const claims = await Promise.all([
            agentPost(coveRunner.runnerToken, '/api/agent/claims/claim', claimBody),
            agentPost(rivalRunner.runnerToken, '/api/agent/claims/claim', claimBody),
        ]);

        const outcomes = claims.map((claim) => claim.body.results?.[0]?.outcome);
        expect([...outcomes].sort()).toEqual(['claimed', 'refused']);
        const loserIndex = outcomes.indexOf('refused');
        const loserToken = [coveRunner.runnerToken, rivalRunner.runnerToken][loserIndex];

        const update = await agentPost(loserToken ?? '', '/api/agent/claims/update', {
            number: created.claim.number,
            status: 'in_progress',
            target: '#concurrent-claim',
        });
        const unclaim = await agentPost(loserToken ?? '', '/api/agent/claims/release', {
            number: created.claim.number,
            target: '#concurrent-claim',
        });
        expect(update).toMatchObject({
            body: { code: 'TASK_CONFLICT' },
            status: 409,
        });
        expect(unclaim).toMatchObject({
            body: { code: 'TASK_CONFLICT' },
            status: 409,
        });

        const [stored] = (await suiteState.harness.sql`
        select assignee_agent_id, status
        from message_claims
        where server_id = ${suiteState.serverId} and message_id = ${created.claim.messageId}
    `) as Array<{ assignee_agent_id: string | null; status: string }>;
        const winnerAgentId = loserIndex === 1 ? suiteState.agentId : peer.agent.id;
        expect(stored).toEqual({
            assignee_agent_id: winnerAgentId,
            status: 'in_progress',
        });
    });

    test('runner claim access fails closed after its parent Channel is deleted', async () => {
        const channelId = 'cht_revokedclaimaccess';
        await suiteState.harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${channelId}, ${suiteState.serverId}, 'channel', 'revoked-claim-access')
    `;
        await suiteState.harness.sql`
        insert into channel_members (server_id, chat_id, user_id)
        values (${suiteState.serverId}, ${channelId}, ${suiteState.ownerUserId})
    `;
        await joinTestChannel(suiteState.harness.sql, {
            agentIds: [suiteState.agentId],
            chatId: channelId,
            serverId: suiteState.serverId,
        });
        const runner = await mintRunner({ chatId: channelId, runId: 'run_revoked_claim_access' });
        const claimed = await agentPost(runner.runnerToken, '/api/agent/claims/create', {
            assignee: '@sage',
            nonce: 'revoked_claim_access_claimed',
            target: '#revoked-claim-access',
            titles: ['Claimed work becomes inaccessible.'],
        });
        const unassigned = await agentPost(runner.runnerToken, '/api/agent/claims/create', {
            nonce: 'revoked_claim_access_unassigned',
            target: '#revoked-claim-access',
            titles: ['Unassigned work becomes inaccessible.'],
        });
        const claimedRow = claimed.body.claims?.[0];
        const unassignedClaim = unassigned.body.claims?.[0];
        expect(claimedRow).toBeTruthy();
        expect(unassignedClaim).toBeTruthy();

        await suiteState.harness.sql`
        update chats set deleted_at = now(), deleted_by_user_id = ${suiteState.ownerUserId}
        where server_id = ${suiteState.serverId} and id = ${channelId}
    `;

        const targetedList = await agentGet(runner.runnerToken, '/api/agent/claims', {
            target: '#revoked-claim-access',
        });
        expect(targetedList).toMatchObject({
            body: { code: 'INVALID_TARGET' },
            status: 404,
        });
        const readableList = await agentGet(runner.runnerToken, '/api/agent/claims', {});
        expect(readableList.status).toBe(200);
        expect(readableList.body.claims).not.toEqual(
            expect.arrayContaining([
                expect.objectContaining({ message: { id: claimedRow?.message.id } }),
                expect.objectContaining({ message: { id: unassignedClaim?.message.id } }),
            ])
        );

        for (const attempt of [
            agentPost(runner.runnerToken, '/api/agent/claims/claim', {
                numbers: [unassignedClaim?.number],
                target: '#revoked-claim-access',
            }),
            agentPost(runner.runnerToken, '/api/agent/claims/update', {
                number: claimedRow?.number,
                status: 'in_review',
                target: '#revoked-claim-access',
            }),
            agentPost(runner.runnerToken, '/api/agent/claims/release', {
                number: claimedRow?.number,
                target: '#revoked-claim-access',
            }),
        ]) {
            await expect(attempt).resolves.toMatchObject({
                body: { code: 'INVALID_TARGET' },
                status: 404,
            });
        }

        const rows = (await suiteState.harness.sql`
        select message_id, assignee_agent_id, status
        from message_claims
        where server_id = ${suiteState.serverId} and chat_id = ${channelId}
        order by number
    `) as Array<{ assignee_agent_id: string | null; message_id: string; status: string }>;
        expect(rows).toEqual([
            {
                assignee_agent_id: suiteState.agentId,
                message_id: claimedRow?.message.id,
                status: 'in_progress',
            },
            {
                assignee_agent_id: null,
                message_id: unassignedClaim?.message.id,
                status: 'todo',
            },
        ]);
    });

    test('claim status updates wait for a newer inline reply to the claimed message', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_claim_freshness',
        });
        const created = await agentPost(minted.runnerToken, '/api/agent/claims/create', {
            assignee: '@sage',
            nonce: 'agent_claim_freshness',
            target: 'captain:@sage',
            titles: ['Incorporate every late correction.'],
        });
        const claim = created.body.claims[0] as {
            message: { id: string };
            number: number;
            version: number;
        };
        const correction = await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.captainChatId,
            content: 'Late correction: include the hostname.',
            nonce: 'claim_freshness_correction',
            replyToMessageId: claim.message.id,
            serverId: suiteState.serverId,
        });

        const held = await agentPost(minted.runnerToken, '/api/agent/claims/update', {
            number: claim.number,
            status: 'in_review',
            target: 'captain:@sage',
        });
        expect(held).toMatchObject({
            body: {
                code: 'TASK_CONFLICT',
                message: expect.stringMatching(/haus message check/u),
            },
            status: 409,
        });

        await recordExactMessagesServed(suiteState.connection.db, {
            agentId: suiteState.agentId,
            messages: [{ chatId: correction.message.chatId, id: correction.message.id }],
            runId: 'run_claim_freshness',
            serverId: suiteState.serverId,
        });
        const updated = await agentPost(minted.runnerToken, '/api/agent/claims/update', {
            number: claim.number,
            status: 'in_review',
            target: 'captain:@sage',
        });
        expect(updated).toMatchObject({
            body: { claim: { status: 'in_review' } },
            status: 200,
        });
    });
}
