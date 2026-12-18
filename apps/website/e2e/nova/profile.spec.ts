import { randomBytes, randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { assertOpaqueId, openChannel, openNewMenuItem } from '../support/server.ts';
import { chatMarkers, novaChat, sqlString, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { openProfile, setupOwner } from './owner.ts';

interface NovaCaptain {
    agentId: string;
    captainChatId: string;
    displayName: string;
    handle: string;
    description: string;
    homeProjectId: string;
    computerId: string;
    runtimeId: string;
    modelId: string;
    reasoningEffort: string;
    keyboard: boolean;
    covered: boolean;
    reopened: boolean;
}

parity('agent.profile', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { client, serverId, sql } = fixture;
        const computerId = `cmp_${randomBytes(12).toString('base64url')}`;
        const computerName = `Recorder ${randomUUID().slice(0, 8)}`;
        sql(`insert into computers(id,server_id,attached_by_user_id,credential_hash,created_at,health,reported_inventory)
            select ${sqlString(computerId)},server_id,attached_by_user_id,repeat('0',64),created_at-interval '1 day','healthy',
              reported_inventory || ${sqlString(JSON.stringify({ name: computerName }))}::jsonb
            from computers where server_id='${serverId}' order by created_at limit 1;
            insert into model_connections(id,server_id,label,provider,auth_kind,position,sealed_credential)
            select 'mc_profile_fixture','${serverId}','Test catalog','chatgpt','oauth',0,'{}'::jsonb
            where not exists (select 1 from model_connections where server_id='${serverId}')`);
        expect(sql(`select count(*) from computers where id=${sqlString(computerId)}`)).toBe('1');
        const projectId = sql(
            `select p.chat_id from projects p join chats c on c.id=p.chat_id where c.name='product' and c.server_id='${serverId}'`
        );
        assertOpaqueId(projectId);
        const readAgent = async (agentId: string) => {
            const [agents, projects] = await Promise.all([
                client.agent.list.query({ serverId }),
                client.project.list.query({ serverId }),
            ]);
            const agent = agents.find((candidate) => candidate.id === agentId);
            const home = projects.find((project) => project.homeAgentIds.includes(agentId));
            return {
                agentId: agent?.id,
                captainChatId: agent?.captainChatId,
                computerId: agent?.computerId,
                description: agent?.description ?? '',
                displayName: agent?.displayName,
                handle: agent?.handle,
                homeProjectId: home?.chatId,
                modelId: agent?.desiredModelId,
                reasoningEffort: agent?.desiredReasoningEffort,
                runtimeId: agent?.desiredRuntimeId,
            };
        };

        const electronName = `Electron Scout ${randomUUID().slice(0, 6)}`;
        await page.reload();
        await openChannel(page, 'all');
        await openNewMenuItem(page, 'New Captain');
        const dialog = page.getByRole('dialog', { name: 'New Captain' });
        await dialog.getByRole('textbox', { name: 'Name' }).fill(electronName);
        await dialog.getByRole('button').filter({ hasText: 'Select a project' }).click();
        await page.getByRole('option', { name: /product/u }).click();
        await dialog.getByRole('button', { name: /Machine/u }).click();
        await page.getByRole('option', { name: computerName }).click();
        await page.screenshot({ path: join(run.output, 'electron-form.png') });
        await dialog.getByRole('button', { name: 'Create Captain' }).click();
        await expect(page).toHaveURL(/\/captain\/[^/]+$/u, { timeout: 15_000 });
        const electronId = new URL(page.url()).hash.split('/').at(-1) ?? '';
        assertOpaqueId(electronId);
        const electron = await readAgent(electronId);
        expect(electron).toMatchObject({
            agentId: electronId,
            computerId,
            displayName: electronName,
            homeProjectId: projectId,
        });

        const novaName = `Nova Scout ${randomUUID().slice(0, 6)}`;
        const request = {
            computerId,
            computerName,
            description: 'Scouts launches for the native comparison.',
            displayName: novaName,
            modelId: 'gpt-5.6-terra',
            modelLabel: 'GPT-5.6 Terra',
            projectId,
            projectName: 'product',
        };
        const before = sql(`select count(*) from agents where server_id='${serverId}'`);
        const nova = await novaChat<NovaCaptain>(run, 'profile', chatMarkers(), request);
        expect(sql(`select count(*) from agents where server_id='${serverId}'`)).toBe(
            String(Number(before) + 1)
        );
        expect(nova).toMatchObject({
            computerId,
            covered: true,
            description: request.description,
            displayName: novaName,
            homeProjectId: projectId,
            keyboard: true,
            modelId: request.modelId,
            reopened: true,
        });
        assertOpaqueId(nova.agentId);
        const saved = await readAgent(nova.agentId);
        expect(saved).toEqual({
            agentId: nova.agentId,
            captainChatId: nova.captainChatId,
            computerId,
            description: request.description,
            displayName: novaName,
            handle: nova.handle,
            homeProjectId: projectId,
            modelId: request.modelId,
            reasoningEffort: nova.reasoningEffort,
            runtimeId: nova.runtimeId,
        });

        await page.reload();
        await openChannel(page, 'all');
        await openProfile(page, novaName);
        const profile = page.getByRole('dialog', { name: 'Captain' });
        await expect(profile.getByRole('button', { name: 'product Project' })).toBeVisible();
        await expect(
            profile.getByText(request.modelLabel, { exact: false }).filter({ visible: true })
        ).toBeVisible();
        for (const file of ['nova-form.png', 'nova.png']) {
            expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
        }
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return { electron, nova: saved };
    })
);
