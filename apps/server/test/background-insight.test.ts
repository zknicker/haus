import { expect, test } from 'bun:test';
import { listQueuedItems } from '../src/agent-delivery/inbox-reads.ts';
import { takeInsight, visibleInsight } from '../src/agent-delivery/pending-insight.ts';
import { connectHausDatabase } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { researchAccess } from '../src/server-mcp/research-access.ts';
import { createTriggerRow } from '../src/triggers/trigger-writes.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';

const fixture = agentCreationFixture();
test('an insight waits for its own Captain chat, deduplicates retries and respects withdrawn access', async () => {
    const { serverId, orbitAgentId: agentId, owner, harness, ownerUserId } = fixture;
    const chat = await openCaptainChat(owner, { serverId, agentId });
    for (const preset of ['gmail', 'google-calendar']) {
        const id = createOpaqueId('mcp');
        await harness.sql`insert into mcp_connections(id,server_id,preset,name,url,auth,connected,header_names,tools)
        values (${id},${serverId},${preset},${preset},${'https://example.test/' + preset},'none',true,'{}','{}')`;
        await harness.sql`insert into mcp_secrets(connection_id,secret) values(${id},${{ headers: {}, oauthScopes: [], tokens: { access_token: 'fixture' }, googleAccount: { operatorId: ownerUserId, generation: 'one' } }}::jsonb)`;
        await harness.sql`insert into project_mcp_connection_grants(server_id,project_id,connection_id)
        select server_id,home_project_id,${id} from agents where id=${agentId}`;
    }
    const conn = await connectHausDatabase(harness.databaseUrl);
    try {
        const { binding } = await researchAccess(conn.db, { agentId, serverId });
        const target = await createTriggerRow(
            conn.db,
            {
                backgroundInsight: true,
                ownerAgentId: agentId,
                createdByUserId: ownerUserId,
                origin: harness.url.origin,
                title: 'Insight',
                serverId,
                instruction: null,
                kind: 'webhook',
            },
            async () => ({ chatId: chat.id, messageId: null }),
            { now: () => new Date() }
        );
        const send = (key: string, timing = 'next') =>
            fetch(target.trigger.url, {
                method: 'POST',
                headers: {
                    authorization: 'Bearer ' + target.secret,
                    'content-type': 'application/json',
                    'idempotency-key': key,
                },
                body: JSON.stringify({
                    binding,
                    expires: Date.now() + 3600000,
                    timing,
                    findings: [{ text: 'Pickup moved', sources: ['mail/id'] }],
                }),
            });
        expect((await send('one')).status).toBe(202);
        expect((await send('one')).status).toBe(200);
        expect(
            (await listQueuedItems(conn.db, agentId, 30)).some((row) =>
                row.content.includes('Pickup moved')
            )
        ).toBe(false);
        const human = {
            addressedReason: 'captain_chat' as const,
            source: 'human',
            chatId: chat.id,
            serverId,
            createdAt: new Date(),
            dedupeKey: 'msg_a',
            id: 'inb_a',
            mentioned: true,
            content: 'Hi',
            noticeRunId: null,
            taskFollowReactivated: false,
        };
        const take = (chatId: string) =>
            takeInsight(conn.db, agentId, 'run_demo', [{ ...human, chatId }]);
        expect(await take('cht_elsewhere')).toHaveLength(0);
        const items = await take(chat.id);
        expect(items).toHaveLength(1);
        expect(await visibleInsight(conn.db, items[0])).toContain('Pickup moved');
        expect(items[0].content).toContain('--cause trf_insight_');
        expect(await take(chat.id)).toHaveLength(0);
        expect((await send('two')).status).toBe(202);
        expect((await send('three', 'now')).status).toBe(202);
        await harness.sql`update mcp_connections set connected=false where server_id=${serverId} and preset='gmail'`;
        expect(await take(chat.id)).toHaveLength(0);
        expect(await visibleInsight(conn.db, items[0])).not.toContain('Pickup moved');
        expect((await send('four', 'now')).status).toBe(409);
    } finally {
        await conn.close();
    }
});
