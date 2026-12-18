import { randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { assertOpaqueId, captainRow, openChannel } from '../support/server.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface NovaTriggers {
    agentId: string;
    triggerId: string;
    title: string;
    instruction: string;
    kind: string;
    status: string;
    fireIds: string[];
    fireCount: number;
    listedBefore: number;
    listedAfter: number;
    covered: boolean;
    keyboard: boolean;
    secretShown: boolean;
    testGatedWhenDisabled: boolean;
    focusReturned: boolean;
}

parity('agent.triggers', (run) =>
    run.electron(async (page, app) => {
        const { client, serverId } = await setupOwner(run);
        const agents = await client.agent.list.query({ serverId });
        const agent = agents.find((candidate) => candidate.displayName === 'Blippy');
        if (!agent) {
            throw new Error('The dev Server must seed Blippy');
        }
        assertOpaqueId(agent.id);
        const readTrigger = async (title: string) => {
            const triggers = await client.trigger.list.query({ agentId: agent.id, serverId });
            return triggers.find((trigger) => trigger.title === title);
        };
        const readFires = (triggerId: string) => client.trigger.runs.query({ serverId, triggerId });

        const electronTitle = `Electron deploy ${randomUUID().slice(0, 6)}`;
        await page.reload();
        await openChannel(page, 'all');
        await captainRow(page, agent.displayName).click();
        const panel = page.getByRole('complementary', { name: 'Captain panel' });
        await panel
            .getByRole('grid', { name: 'Setup' })
            .getByRole('row', { name: 'All settings', exact: true })
            .click();
        await panel
            .getByRole('grid', { name: 'All settings' })
            .getByRole('row', { name: 'Automations', exact: true })
            .click();
        await panel.getByRole('button', { name: 'New Trigger' }).click();
        const form = page.getByRole('dialog');
        await form.getByRole('textbox', { name: 'Name' }).fill(electronTitle);
        await form.getByRole('textbox', { name: 'Instruction' }).fill('Summarize the deploy.');
        await form.getByRole('button', { name: /Trigger type/u }).press('Space');
        await page.getByRole('option', { name: /Webhook/u }).press('Enter');
        await form.getByRole('button', { name: 'Create' }).click();
        const detail = page.getByRole('dialog');
        await expect(detail.getByRole('heading', { name: electronTitle })).toBeVisible();
        await expect(detail.getByText('Webhook trigger', { exact: true })).toBeVisible();
        const electronTrigger = await readTrigger(electronTitle);
        expect(electronTrigger).toMatchObject({ kind: 'webhook', status: 'armed' });
        if (!electronTrigger) {
            throw new Error('Electron did not create its Trigger');
        }
        await detail.getByRole('button', { name: 'Test', exact: true }).click();
        await expect(detail.getByText(/application\/json/u).first()).toBeVisible({
            timeout: 15_000,
        });
        await expect.poll(async () => (await readFires(electronTrigger.id)).length).toBe(1);
        await detail.getByText('Close', { exact: true }).press('Enter');
        await expect(detail).toHaveCount(0);

        const toggle = panel.getByRole('switch', { name: `${electronTitle} armed` });
        await expect(toggle).toBeChecked();
        await toggle.focus();
        await page.keyboard.press('Space');
        await expect(toggle).not.toBeChecked();
        await expect.poll(async () => (await readTrigger(electronTitle))?.status).toBe('disabled');

        await panel.getByRole('button', { name: 'Automation history' }).click();
        await page.getByRole('menuitem', { name: 'Trigger history' }).click();
        const history = page.getByRole('dialog', { name: 'History' });
        await expect(history.getByText(electronTitle).first()).toBeVisible();
        await history.getByRole('button', { name: 'Close', exact: true }).first().click();
        await expect(history).toHaveCount(0);

        const request = {
            agentId: agent.id,
            agentName: agent.displayName,
            instruction: 'Post a one-line deploy summary.',
            title: `Nova deploy ${randomUUID().slice(0, 6)}`,
        };
        const nova = await novaChat<NovaTriggers>(run, 'triggers', chatMarkers(), request);
        expect(nova).toMatchObject({
            agentId: agent.id,
            covered: true,
            focusReturned: true,
            instruction: request.instruction,
            keyboard: true,
            kind: 'webhook',
            secretShown: true,
            status: 'disabled',
            testGatedWhenDisabled: true,
            title: request.title,
        });
        expect(nova.listedAfter).toBe(nova.listedBefore + 1);
        assertOpaqueId(nova.triggerId);
        const saved = await readTrigger(request.title);
        expect(saved).toMatchObject({
            fireCount: 1,
            id: nova.triggerId,
            instruction: request.instruction,
            kind: 'webhook',
            status: 'disabled',
        });
        const fires = await readFires(nova.triggerId);
        expect(fires.map((fire) => fire.id)).toEqual(nova.fireIds);
        expect(fires).toHaveLength(1);
        expect(fires[0]?.contentType).toBe('application/json');

        expect(statSync(join(run.output, 'nova.png')).size).toBeGreaterThan(0);
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return {
            electron: { fires: 1, status: 'disabled', triggerId: electronTrigger.id },
            nova: { fireIds: nova.fireIds, status: saved?.status, triggerId: nova.triggerId },
        };
    })
);
