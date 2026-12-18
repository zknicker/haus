import { randomBytes, randomUUID } from 'node:crypto';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { serverStateFile } from '../support/server-state.ts';
import { assertOpaqueId, openChannel, openNewMenuItem, runPsql } from '../support/server.ts';
import { nova, parity } from './journey.ts';

parity('shell.home', async (run) => {
    const first = `Electron ${randomUUID()}`;
    const second = `Nova ${randomUUID()}`;
    const { databaseUrl } = JSON.parse(readFileSync(serverStateFile(), 'utf8'));
    const db = new URL(databaseUrl);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/haus_test' || db.password) {
        throw new Error('Home fixtures require the isolated test database');
    }
    const sql = (query: string) => runPsql(databaseUrl, query);
    const computerId = `cmp_${randomBytes(12).toString('base64url')}`;
    const read = (prompt: string, projectId: string) => {
        const tasks = JSON.parse(
            sql(`select coalesce(json_agg(json_build_object(
            'taskId',t.id,'shortId',t.short_id,'chatId',m.chat_id,'messageId',m.id,
            'prompt',m.content,'sequence',m.sequence,'projectId',t.project_id,
            'computerId',t.computer_id,'model',t.model,'effort',a.desired_reasoning_effort
        )), '[]') from chat_messages m
        left join tasks t on t.chat_id=m.chat_id
        left join agents a on a.id=t.agent_id
        where m.content='${prompt}'`)
        );
        expect(tasks).toHaveLength(1);
        const [task] = tasks;
        expect(task).toMatchObject({
            taskId: expect.any(String),
            shortId: expect.any(String),
            chatId: expect.any(String),
            messageId: expect.any(String),
            projectId,
            computerId,
            prompt,
            sequence: 1,
            model: 'gpt-5.6-terra',
            effort: 'medium',
        });
        return task;
    };
    const { electron, projectId } = await run.electron(async (page) => {
        await openNewMenuItem(page, 'New project');
        await page.getByRole('textbox', { name: 'Project name' }).fill('planning');
        await page.getByRole('button', { name: 'Create', exact: true }).click();
        await expect(page.getByRole('textbox', { name: 'Message planning' })).toBeVisible({
            timeout: 15_000,
        });
        const projectId = sql(
            "select chat_id from projects p join chats c on c.id=p.chat_id where c.name='planning'"
        );
        assertOpaqueId(projectId);
        sql(`insert into computers(id,server_id,attached_by_user_id,credential_hash,created_at,reported_inventory)
          select '${computerId}',server_id,attached_by_user_id,repeat('0',64),created_at-interval '1 day',
            reported_inventory || '{"name":"Studio Mac"}'::jsonb from computers;
          insert into model_connections(id,server_id,label,provider,auth_kind,position,sealed_credential)
          select 'mc_fixture',server_id,'Test catalog','chatgpt','oauth',0,'{}'::jsonb from projects where chat_id='${projectId}'`);
        await openChannel(page, 'product');
        await expect(page.getByRole('textbox', { name: 'Message product' })).toBeVisible();
        await page.reload();
        await openNewMenuItem(page, 'New task');
        const composer = page.getByRole('textbox', { name: 'Start a Task' });
        await expect(composer).toBeVisible();
        const choose = async (from: string, to: string) => {
            await page
                .locator('.home-composer')
                .getByRole('button', { name: new RegExp(from, 'u') })
                .click();
            await page.getByRole('option', { name: to }).click();
        };
        await choose('product', 'planning');
        await choose('Development Mac', 'Studio Mac');
        const trigger = page.locator('.home-composer .model-selector__trigger');
        await trigger.click();
        const search = page.locator('.model-selector__popover').getByPlaceholder('Search models');
        await expect(search).toBeFocused();
        await page.screenshot({ path: join(run.output, 'electron-model.png') });
        await search.fill('no such model');
        await search.press('Enter');
        await expect(search).toBeFocused();
        await search.press('Escape');
        await expect(search).toHaveValue('');
        await search.press('Escape');
        await expect(trigger).toBeFocused();
        await trigger.click();
        await search.fill('terra');
        await search.press('ArrowDown');
        await page.keyboard.press('Enter');
        await expect(trigger).toContainText('GPT-5.6 Terra');
        await expect(trigger).toBeFocused();
        await composer.fill(first);
        await page.screenshot({ path: join(run.output, 'electron-home.png') });
        await page.getByRole('button', { name: 'Send', exact: true }).click();
        await expect(
            page.locator('[data-message-id]').getByText(first, { exact: true })
        ).toBeInViewport();
        const electron = read(first, projectId);
        await expect(
            page
                .locator(`[data-message-id="${electron.messageId}"]`)
                .getByText(first, { exact: true })
        ).toBeInViewport();
        await expect(page).toHaveURL(new RegExp('/tasks/' + electron.shortId + '$', 'u'));
        const tabs = page
            .getByRole('navigation', { name: 'Tabs', exact: true })
            .locator('.workspace-tab');
        await expect(tabs).toHaveCount(2);
        await expect(tabs.nth(0).getByRole('button', { name: 'Home', exact: true })).toBeVisible();
        await expect(tabs.nth(1)).toHaveAttribute('data-active', 'true');
        return { electron, projectId };
    });
    writeFileSync(join(run.output, 'electron.json'), JSON.stringify(electron));
    const count = () => sql(`select count(*) from tasks where project_id='${projectId}'`);
    expect(count()).toBe('1');
    await nova(run, 'home', first, second, AbortSignal.timeout(30_000));
    expect(count()).toBe('2');
    expect(read(first, projectId)).toEqual(electron);
    const native = read(second, projectId);
    expect(native.taskId).not.toBe(electron.taskId);
    expect(JSON.parse(readFileSync(join(run.output, 'nova.json'), 'utf8'))).toEqual(native);
    for (const file of ['nova-home.png', 'nova.png']) {
        expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
    }
    return { electron, nova: native };
});
