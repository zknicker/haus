import { expect, test } from 'bun:test';
import { triggerBurstLimit } from '../src/triggers/trigger-rate-limit.ts';
import {
    createOperatorTrigger,
    fire,
    agentRequest,
    suiteState,
} from './haus-trigger-api.fixture.ts';

export function registerAnchorsHumanCreatedTriggerCases() {
    test('anchors a human-created trigger on the Captain chat and writes no receipt', async () => {
        const created = await suiteState.owner.trpc.trigger.create.mutate({
            agentId: suiteState.sageAgentId,
            instruction: 'Summarize the payload here.',
            kind: 'webhook',
            serverId: suiteState.serverId,
            title: 'App-created test',
        });

        expect(created.secret).toMatch(/^grtt_[\w-]{43}$/u);
        expect(created.url).toBe(
            new URL(`/api/triggers/${created.trigger.id}`, suiteState.harness.url).toString()
        );
        expect(created.curl).toContain(`Authorization: Bearer ${created.secret}`);
        expect(created.trigger).toMatchObject({
            createdByHandle: 'trigger-owner',
            createdByUserId: suiteState.ownerUserId,
            instruction: 'Summarize the payload here.',
            kind: 'webhook',
            ownerAgentId: suiteState.sageAgentId,
            status: 'armed',
            url: created.url,
        });

        const [dm] = (await suiteState.harness.sql`
        select c.id from chats c
        where c.server_id = ${suiteState.serverId}
          and c.kind = 'captain'
          and c.captain_agent_id = ${suiteState.sageAgentId}
    `) as { id: string }[];
        expect(created.trigger.anchorMessageId).toBeNull();
        expect(created.trigger.anchorChatId).toBe(dm.id);
        const dmMessages = (await suiteState.harness.sql`
        select id from chat_messages where server_id = ${suiteState.serverId} and chat_id = ${dm.id}
    `) as { id: string }[];
        expect(dmMessages).toEqual([]);

        await expect(fire(created.trigger.id, created.secret, '{"ok":true}')).resolves.toBe(202);
        const [fired] = (await suiteState.harness.sql`
        select work.chat_id, work.content from agent_inbox work
        join trigger_fires fire
          on fire.server_id = work.server_id and fire.id = work.dedupe_key
        where work.server_id = ${suiteState.serverId} and fire.trigger_id = ${created.trigger.id}
    `) as { chat_id: string; content: string }[];
        expect(fired.chat_id).toBe(dm.id);
        expect(fired.content).toContain('⚡ Trigger: App-created test');
        const fireReceipts = (await suiteState.harness.sql`
        select id from chat_messages
        where server_id = ${suiteState.serverId} and content = ${'⚡ Trigger: App-created test'}
    `) as { id: string }[];
        expect(fireReceipts).toEqual([]);
    });

    test('edits the title and instruction, and refuses an empty edit', async () => {
        const created = await createOperatorTrigger('Editable', 'Original instruction.');

        const renamed = await suiteState.admin.trpc.trigger.update.mutate({
            serverId: suiteState.serverId,
            title: 'Renamed',
            triggerId: created.trigger.id,
        });
        const cleared = await suiteState.admin.trpc.trigger.update.mutate({
            instruction: null,
            serverId: suiteState.serverId,
            triggerId: created.trigger.id,
        });

        expect(renamed.trigger).toMatchObject({
            instruction: 'Original instruction.',
            title: 'Renamed',
            version: created.trigger.version + 1,
        });
        expect(cleared.trigger).toMatchObject({
            instruction: null,
            title: 'Renamed',
            version: created.trigger.version + 2,
        });
        await expect(
            // @ts-expect-error the input schema requires at least one editable field
            suiteState.admin.trpc.trigger.update.mutate({
                serverId: suiteState.serverId,
                triggerId: created.trigger.id,
            })
        ).rejects.toThrow();
    });

    test('rotating from the App retires the previous secret immediately', async () => {
        const created = await createOperatorTrigger('Operator rotatable');

        const rotated = await suiteState.owner.trpc.trigger.rotate.mutate({
            serverId: suiteState.serverId,
            triggerId: created.trigger.id,
        });

        expect(rotated.secret).toMatch(/^grtt_/u);
        expect(rotated.secret).not.toBe(created.secret);
        expect(rotated.curl).toContain(`Authorization: Bearer ${rotated.secret}`);
        await expect(fire(created.trigger.id, created.secret)).resolves.toBe(401);
        await expect(fire(created.trigger.id, rotated.secret)).resolves.toBe(202);
    });

    test('a test fire rides the same path a real delivery takes', async () => {
        const created = await createOperatorTrigger('Testable', 'Post the failing job.');

        const { fireId } = await suiteState.admin.trpc.trigger.test.mutate({
            serverId: suiteState.serverId,
            triggerId: created.trigger.id,
        });

        expect(fireId).toMatch(/^trf_/u);
        const [row] = (await suiteState.harness.sql`
        select content_type, dedupe_key, payload from trigger_fires where id = ${fireId}
    `) as { content_type: string; dedupe_key: string | null; payload: string }[];
        expect(row).toMatchObject({ content_type: 'application/json', dedupe_key: null });
        expect(JSON.parse(row.payload)).toEqual({
            sentAt: expect.stringMatching(/^\d{4}-/u),
            sentBy: 'trigger-admin',
            test: true,
        });
        const receipts = (await suiteState.harness.sql`
        select id from chat_messages where nonce = ${`trigger:fire:${fireId}`}
    `) as { id: string }[];
        expect(receipts).toEqual([]);
        const [pending] = (await suiteState.harness.sql`
        select agent_id, content, source, state from agent_inbox
        where dedupe_key = ${fireId}
    `) as { agent_id: string; content: string; source: string; state: string }[];
        expect(pending).toMatchObject({
            agent_id: suiteState.sageAgentId,
            source: 'trigger',
            state: 'queued',
        });
        expect(pending.content).toContain('⚡ Trigger: Testable');
        expect(pending.content).toContain('Instruction: Post the failing job.');
        expect(pending.content).toContain('"test":true');
        expect(pending.content.split('\n').at(-1)).toBe(
            `reply with: --cause ${fireId} on haus message send (a fire is not a message: it takes no claim, so do not create one)`
        );
        await expect(
            suiteState.admin.trpc.trigger.runs.query({
                serverId: suiteState.serverId,
                triggerId: created.trigger.id,
            })
        ).resolves.toContainEqual(expect.objectContaining({ id: fireId }));
    });

    test('a test fire refuses a disabled trigger and spends the same rate budget', async () => {
        const disabledTrigger = await createOperatorTrigger('Disabled for testing');
        await suiteState.owner.trpc.trigger.setStatus.mutate({
            serverId: suiteState.serverId,
            status: 'disabled',
            triggerId: disabledTrigger.trigger.id,
        });
        await expect(
            suiteState.owner.trpc.trigger.test.mutate({
                serverId: suiteState.serverId,
                triggerId: disabledTrigger.trigger.id,
            })
        ).rejects.toThrow(/disabled/i);
        const noFires = (await suiteState.harness.sql`
        select id from trigger_fires where trigger_id = ${disabledTrigger.trigger.id}
    `) as { id: string }[];
        expect(noFires).toHaveLength(0);

        const noisy = await createOperatorTrigger('Noisy for testing');
        for (let index = 0; index < triggerBurstLimit; index += 1) {
            await expect(fire(noisy.trigger.id, noisy.secret, String(index))).resolves.toBe(202);
        }

        await expect(
            suiteState.owner.trpc.trigger.test.mutate({
                serverId: suiteState.serverId,
                triggerId: noisy.trigger.id,
            })
        ).rejects.toThrow(/rate limit/i);
    });

    test('keeps every operator Trigger procedure to Owners and Admins', async () => {
        const created = await createOperatorTrigger('Members may not touch this');
        const triggerId = created.trigger.id;

        for (const call of [
            () => suiteState.member.trpc.trigger.list.query({ serverId: suiteState.serverId }),
            () =>
                suiteState.member.trpc.trigger.history.query({
                    agentId: suiteState.sageAgentId,
                    serverId: suiteState.serverId,
                }),
            () =>
                suiteState.member.trpc.trigger.runs.query({
                    serverId: suiteState.serverId,
                    triggerId,
                }),
            () =>
                suiteState.member.trpc.trigger.create.mutate({
                    agentId: suiteState.sageAgentId,
                    kind: 'webhook',
                    serverId: suiteState.serverId,
                    title: 'Not allowed',
                }),
            () =>
                suiteState.member.trpc.trigger.update.mutate({
                    serverId: suiteState.serverId,
                    title: 'Not allowed',
                    triggerId,
                }),
            () =>
                suiteState.member.trpc.trigger.setStatus.mutate({
                    serverId: suiteState.serverId,
                    status: 'disabled',
                    triggerId,
                }),
            () =>
                suiteState.member.trpc.trigger.rotate.mutate({
                    serverId: suiteState.serverId,
                    triggerId,
                }),
            () =>
                suiteState.member.trpc.trigger.test.mutate({
                    serverId: suiteState.serverId,
                    triggerId,
                }),
            () =>
                suiteState.member.trpc.trigger.delete.mutate({
                    serverId: suiteState.serverId,
                    triggerId,
                }),
        ]) {
            await expect(call()).rejects.toThrow(/Owner or Admin/i);
        }
        await expect(
            suiteState.outsider.trpc.trigger.list.query({ serverId: suiteState.serverId })
        ).rejects.toThrow(/member/i);
        await expect(
            suiteState.outsider.trpc.trigger.test.mutate({
                serverId: suiteState.serverId,
                triggerId,
            })
        ).rejects.toThrow(/member/i);
        const [survivor] = (await suiteState.harness.sql`
        select status from triggers where id = ${triggerId}
    `) as { status: string }[];
        expect(survivor.status).toBe('armed');
    });

    test('refuses a kind Haus does not have, on both authoring paths', async () => {
        await expect(
            suiteState.owner.trpc.trigger.create.mutate({
                agentId: suiteState.sageAgentId,
                // @ts-expect-error the wire enum has exactly one member today
                kind: 'schedule',
                serverId: suiteState.serverId,
                title: 'Unknown kind',
            })
        ).rejects.toThrow();
        const refused = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            kind: 'schedule',
            messageId: suiteState.sageAnchorId,
            title: 'Unknown kind',
        });
        expect(refused).toMatchObject({ body: { code: 'INVALID_ARG' }, status: 400 });
    });
}
