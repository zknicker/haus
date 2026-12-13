import { expect, test } from 'bun:test';
import { recordExactMessagesServed } from '../src/agent-delivery/cursors.ts';
import { mintRunner, agentGet, agentPost, suiteState } from './haus-agent-run.fixture.ts';
import { homeAgentsInChannel } from './project-home.fixture.ts';
import { createTestProject } from './project.fixture.ts';
import { captureAllTopics, publishedKinds } from './realtime-capture.ts';

export function registerThePortedAgentDirectoryCases() {
    test('the ported Agent directory reports each channel as a Project with its home Agents', async () => {
        await createTestProject(suiteState.owner, {
            agentIds: [],
            key: 'RES',
            name: 'research',
            serverId: suiteState.serverId,
        });
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_directory_1',
        });

        const info = await agentGet(minted.runnerToken, '/api/agent/channels/info', {
            target: '#research',
        });
        expect(info.body).toMatchObject({
            handle: 'research',
            home: false,
            homeAgents: [],
            project: 'RES',
        });

        const directory = await agentGet(minted.runnerToken, '/api/agent/server', {
            channels: 'true',
            home: 'true',
        });
        expect(directory.body.channels).toEqual([
            expect.objectContaining({ home: true, homeAgents: expect.arrayContaining(['sage']) }),
        ]);
        const home = await agentGet(minted.runnerToken, '/api/agent/channels/members', {
            target: `#${String(directory.body.channels?.[0]?.handle)}`,
        });
        expect(home.body.members).toEqual(
            expect.arrayContaining([expect.objectContaining({ handle: 'sage', role: 'agent' })])
        );
        const research = await agentGet(minted.runnerToken, '/api/agent/channels/members', {
            target: '#research',
        });
        expect(research.body.members).not.toEqual(
            expect.arrayContaining([expect.objectContaining({ handle: 'sage' })])
        );
    });

    test('the ported Agent claim flow creates, claims, updates, and releases its own work', async () => {
        const realtime = captureAllTopics();
        await homeAgentsInChannel(
            suiteState.harness.sql,
            suiteState.serverId,
            'cht_targetchannel01',
            [suiteState.agentId]
        );
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_claims_1',
        });
        const created = await agentPost(minted.runnerToken, '/api/agent/claims/create', {
            nonce: 'agent_claims_create_1',
            target: '#dispatch',
            titles: ['Audit the delivery boundary'],
        });
        expect(created).toMatchObject({
            body: {
                claims: [
                    {
                        assignee: null,
                        number: 1,
                        status: 'todo',
                        target: '#dispatch',
                        version: 1,
                    },
                ],
            },
            status: 200,
        });

        const claimed = await agentPost(minted.runnerToken, '/api/agent/claims/claim', {
            numbers: [1],
            target: '#dispatch',
        });
        expect(claimed.body.results[0]).toMatchObject({
            outcome: 'claimed',
            claim: {
                assignee: { handle: 'sage', id: suiteState.agentId },
                status: 'in_progress',
                version: 2,
            },
        });
        const repeatedClaim = await agentPost(minted.runnerToken, '/api/agent/claims/claim', {
            numbers: [1],
            target: '#dispatch',
        });
        expect(repeatedClaim.body.results[0]).toMatchObject({
            outcome: 'already_yours',
            claim: {
                assignee: { handle: 'sage', id: suiteState.agentId },
                status: 'in_progress',
                version: 2,
            },
        });
        const updated = await agentPost(minted.runnerToken, '/api/agent/claims/update', {
            number: 1,
            status: 'in_review',
            target: '#dispatch',
        });
        expect(updated.body.claim).toMatchObject({
            assignee: { handle: 'sage', id: suiteState.agentId },
            status: 'in_review',
            version: 3,
        });
        const unclaimed = await agentPost(minted.runnerToken, '/api/agent/claims/release', {
            number: 1,
            target: '#dispatch',
        });
        expect(unclaimed.body.claim).toMatchObject({
            assignee: null,
            status: 'in_review',
            version: 4,
        });

        const [row] = (await suiteState.harness.sql`
        select created_by_agent_id, created_by_user_id, assignee_agent_id
        from message_claims
        where server_id = ${suiteState.serverId} and chat_id = 'cht_targetchannel01' and number = 1
    `) as Array<{
            assignee_agent_id: string | null;
            created_by_agent_id: string | null;
            created_by_user_id: string | null;
        }>;
        expect(row).toEqual({
            assignee_agent_id: null,
            created_by_agent_id: suiteState.agentId,
            created_by_user_id: null,
        });
        const [claimMessage] = (await suiteState.harness.sql`
        select id from chat_messages
        where server_id = ${suiteState.serverId} and content = 'Audit the delivery boundary'
    `) as Array<{ id: string }>;
        expect(await publishedKinds(realtime, claimMessage?.id ?? '')).toEqual([
            'claim.created',
            'claim.updated',
            'claim.updated',
            'claim.updated',
            'message.created',
        ]);
        const regular = await suiteState.owner.trpc.chat.send.mutate({
            chatId: 'cht_targetchannel01',
            content: 'Turn this ordinary message into claimed work.',
            nonce: 'human_claim_conversion_1',
            serverId: suiteState.serverId,
        });
        const existingReply = await suiteState.owner.trpc.chat.send.mutate({
            chatId: 'cht_targetchannel01',
            content: 'Existing reply context must survive claim conversion.',
            nonce: 'human_claim_conversion_reply_1',
            replyToMessageId: regular.message.id,
            serverId: suiteState.serverId,
        });
        await recordExactMessagesServed(suiteState.connection.db, {
            agentId: suiteState.agentId,
            messages: [{ chatId: existingReply.message.chatId, id: existingReply.message.id }],
            runId: 'run_claims_1',
            serverId: suiteState.serverId,
        });
        const converted = await agentPost(minted.runnerToken, '/api/agent/claims/claim', {
            messageId: regular.message.id.slice(4, 12),
            target: '#dispatch',
        });
        expect(converted).toMatchObject({
            body: {
                results: [
                    {
                        outcome: 'claimed',
                        claim: {
                            assignee: { handle: 'sage', id: suiteState.agentId },
                            number: 2,
                            status: 'in_progress',
                            target: '#dispatch',
                        },
                    },
                ],
            },
            status: 200,
        });
        const preservedReplies = await suiteState.owner.trpc.chat.messages.query({
            chatId: 'cht_targetchannel01',
            replyRootMessageId: regular.message.id,
            serverId: suiteState.serverId,
        });
        expect(preservedReplies.messages).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    content: 'Existing reply context must survive claim conversion.',
                    id: existingReply.message.id,
                }),
            ])
        );
        const [convertedRow] = (await suiteState.harness.sql`
        select origin, message_id, assignee_agent_id
        from message_claims
        where server_id = ${suiteState.serverId} and chat_id = 'cht_targetchannel01' and number = 2
    `) as Array<{ assignee_agent_id: string | null; message_id: string; origin: string }>;
        expect(convertedRow).toEqual({
            assignee_agent_id: suiteState.agentId,
            message_id: regular.message.id,
            origin: 'claimed',
        });
        expect(await publishedKinds(realtime, regular.message.id)).toEqual([
            'claim.created',
            'message.created',
        ]);
        realtime.stop();
    });
}
