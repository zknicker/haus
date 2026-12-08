import { expect, test } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import { createHausClient } from './haus-client.ts';
import { startHausServerHarness } from './haus-server-harness.ts';

test('concurrent Agent DM sends commit while Server-scoped reads keep arriving', async () => {
    const harness = await startHausServerHarness();
    const owner = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_send_serialize_owner')
    );
    try {
        const server = await owner.trpc.server.create.mutate({
            displayName: 'Send Serialize',
            slug: 'send-serialize',
        });
        const serverId = server.id;
        const [{ id: ownerUserId }] = await harness.sql`
            select id from users where auth_subject = 'user_send_serialize_owner'
        `;
        const computerId = 'cmp_sendserializecmp';
        await harness.sql`
            insert into computers (
                id, server_id, attached_by_user_id, credential_hash, reported_inventory, health
            )
            values (
                ${computerId}, ${serverId}, ${ownerUserId}, ${'e'.repeat(64)},
                ${{ runtimes: [{ id: 'codex', label: 'Codex', models: [{ id: 'gpt-5.6-sol', label: 'Sol' }] }] }}::jsonb,
                'healthy'
            )
        `;
        const created = await createHomedAgent(owner, {
            computerId,
            displayName: 'Blippy',
            handle: 'blippy',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId,
        });
        const agentId = created.agent.id;
        const sends = 12;

        await Promise.all(
            Array.from({ length: sends }, (_, index) => [
                owner.trpc.chat.send.mutate({
                    agentId,
                    content: `serialized send ${index}`,
                    nonce: `send-serialize-${index}`,
                    serverId,
                    targetKind: 'captain' as const,
                }),
                owner.trpc.server.list.query(),
                owner.trpc.chat.list.query({ serverId }),
            ]).flat()
        );

        await owner.trpc.chat.send.mutate({
            agentId,
            content: 'after the crowd',
            nonce: 'send-serialize-after',
            serverId,
            targetKind: 'captain',
        });

        const [{ total }] = await harness.sql`
            select count(*)::int as total from chat_messages where server_id = ${serverId}
        `;
        expect(total).toBe(sends + 1);
    } finally {
        owner.close();
        await harness.close();
    }
});
