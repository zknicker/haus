import { expect, test } from 'bun:test';
import { triggerBurstLimit } from '../src/triggers/trigger-rate-limit.ts';
import {
    createTrigger,
    fire,
    agentRequest,
    sendAnchor,
    suiteState,
} from './haus-triggers.fixture.ts';
import { createTestProject } from './project.fixture.ts';

export function registerAnswersReplayHistorySpendingCases() {
    test('answers a replay from history without spending rate-limit budget', async () => {
        const created = await createTrigger('Replayed alert');
        const triggerId = created.body.trigger?.id ?? '';
        const options = { idempotencyKey: 'replay-1', secret: created.body.secret };

        const first = await fire(triggerId, options);
        for (let index = 0; index < triggerBurstLimit + 5; index += 1) {
            const replay = await fire(triggerId, options);
            expect(replay.status).toBe(200);
            expect(replay.body.fireId).toBe(first.body.fireId);
        }

        await expect(fire(triggerId, { secret: created.body.secret })).resolves.toMatchObject({
            status: 202,
        });
    });

    test('rate limits a disabled trigger like any other', async () => {
        const created = await createTrigger('Disabled and noisy');
        const triggerId = created.body.trigger?.id ?? '';
        await agentRequest('POST', `/api/agent/triggers/${triggerId}/disable`);
        for (let index = 0; index < triggerBurstLimit; index += 1) {
            const refused = await fire(triggerId, { secret: created.body.secret });
            expect(refused.status).toBe(409);
        }

        const limited = await fire(triggerId, { secret: created.body.secret });

        expect(limited).toMatchObject({ body: { code: 'rate_limited' }, status: 429 });
    });

    test('refuses a disabled trigger without recording a fire', async () => {
        const created = await createTrigger('Disabled trigger');
        const triggerId = created.body.trigger?.id ?? '';
        await agentRequest('POST', `/api/agent/triggers/${triggerId}/disable`);

        const refused = await fire(triggerId, { secret: created.body.secret });

        expect(refused).toMatchObject({ body: { code: 'trigger_disabled' }, status: 409 });
        const fires = (await suiteState.harness.sql`
        select id from trigger_fires where trigger_id = ${triggerId}
    `) as { id: string }[];
        expect(fires).toHaveLength(0);

        await agentRequest('POST', `/api/agent/triggers/${triggerId}/enable`);
        await expect(fire(triggerId, { secret: created.body.secret })).resolves.toMatchObject({
            status: 202,
        });
    });

    test('disables a trigger whose anchor Chat can no longer be written', async () => {
        const stranding = {
            agentIds: [suiteState.agentId],
            name: 'stranded',
            serverId: suiteState.serverId,
        };
        const strandedChannel = await createTestProject(suiteState.owner, stranding);
        const stranded = await sendAnchor(
            strandedChannel.id,
            'Watch this',
            'trigger_stranded_anchor'
        );
        const created = await createTrigger('Stranded trigger', { messageId: stranded });
        const triggerId = created.body.trigger?.id ?? '';
        const [archiver] = (await suiteState.harness.sql`
        select id from users where auth_subject = 'user_trigger_owner'
    `) as { id: string }[];
        await suiteState.harness.sql`
        update chats
        set archived_at = now(), archived_by_user_id = ${archiver.id}
        where id = ${strandedChannel.id}
    `;

        const refused = await fire(triggerId, { secret: created.body.secret });

        expect(refused).toMatchObject({ body: { code: 'trigger_unavailable' }, status: 409 });
        const [row] = (await suiteState.harness.sql`
        select disabled_at, status from triggers where id = ${triggerId}
    `) as { disabled_at: Date | null; status: string }[];
        expect(row.status).toBe('disabled');
        expect(row.disabled_at).not.toBeNull();
        await expect(fire(triggerId, { secret: created.body.secret })).resolves.toMatchObject({
            body: { code: 'trigger_disabled' },
            status: 409,
        });
    });
}
