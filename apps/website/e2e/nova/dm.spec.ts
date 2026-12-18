import { expect } from '@playwright/test';
import { z } from 'zod';
import { createHomedAgent } from '../support/project.ts';
import { assertOpaqueId } from '../support/server.ts';
import { chatMarkers, novaChat, readChatMarkers, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { openProfile, setupOwner } from './owner.ts';

const opening = z.object({
    fields: z.array(z.object({ label: z.string(), value: z.string().min(1) })),
    focusRestored: z.literal(true),
    menu: z.array(z.string()),
    messages: z.number(),
});
const report = z.object({
    after: opening,
    agentID: z.string(),
    before: opening,
    chatID: z.string(),
    messageID: z.string(),
});
const computers = z.array(
    z.object({
        health: z.string(),
        id: z.string(),
        name: z.string().nullable(),
        reportedInventory: z
            .object({
                runtimes: z.array(
                    z.object({ models: z.array(z.object({ id: z.string(), label: z.string() })) })
                ),
            })
            .nullable()
            .optional(),
    })
);
const projects = z.array(
    z.object({ archived: z.boolean(), homeAgentIds: z.array(z.string()), name: z.string() })
);

parity('chat.dm', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const serverId = fixture.serverId;
        const [computerFixture] = await fixture.client.computer.list.query({ serverId });
        if (!computerFixture) {
            throw new Error('An isolated Computer is required.');
        }
        const { agent } = await createHomedAgent(fixture.client, {
            computerId: computerFixture.id,
            displayName: 'Scout',
            handle: 'scout',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId,
        });
        const chatId = agent.captainChatId ?? undefined;
        assertOpaqueId(chatId);
        const count = () =>
            Number(fixture.sql(`select count(*) from chat_messages where chat_id='${chatId}'`));
        expect(count(), 'The new DM must start empty').toBe(0);

        await page.reload();
        await openProfile(page, agent.displayName);
        await page.keyboard.press('Escape');
        await expect(page.getByRole('dialog', { name: 'Captain' })).toHaveCount(0);

        const markers = chatMarkers();
        const request = {
            agentID: agent.id,
            chatID: chatId,
            content: markers.nova,
            name: agent.displayName,
        };
        const result = report.parse(await novaChat(run, 'dm', markers, request));
        expect(result).toMatchObject({ agentID: agent.id, chatID: chatId });
        expect(count()).toBe(1);
        expect(readChatMarkers(fixture, [markers.nova])).toEqual([
            expect.objectContaining({ chatId, id: result.messageID, authorId: fixture.owner }),
        ]);

        const home = projects
            .parse(await fixture.client.project.list.query({ serverId }))
            .find((project) => !project.archived && project.homeAgentIds.includes(agent.id));
        const computer = computers
            .parse(await fixture.client.computer.list.query({ serverId }))
            .find((candidate) => candidate.id === agent.computerId);
        const modelId = agent.effectiveModelId ?? agent.desiredModelId;
        const model =
            computer?.reportedInventory?.runtimes
                .flatMap((runtime) => runtime.models)
                .find((candidate) => candidate.id === modelId)?.label ?? modelId;
        const fields = Object.fromEntries(
            result.before.fields.map(({ label, value }) => [label, value])
        );
        expect(Object.keys(fields)).toEqual([
            'Name',
            'Handle',
            'Description',
            'Project',
            'Machine',
            'Model',
            'Created',
        ]);
        expect(fields).toMatchObject({
            Handle: `@${agent.handle}`,
            Name: agent.displayName,
            Project: home?.name ?? 'No home Project',
        });
        expect(fields.Machine).toContain(computer ? (computer.name ?? 'Machine') : 'unavailable');
        expect(fields.Model?.startsWith(model)).toBe(true);
        expect(result.after.fields).toEqual(result.before.fields);
        for (const { menu } of [result.before, result.after]) {
            expect(menu).toContain('Profile');
        }

        await page.reload();
        await openProfile(page, agent.displayName);
        await verifyNovaCaptures(app, run.output, ['nova-empty.png', 'nova.png']);
        return { ...result, fields, model, project: home?.name ?? null };
    })
);
