import { randomBytes } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { serverStateFile } from '../support/server-state.ts';
import { assertOpaqueId, openChannel, openNewMenuItem, runPsql } from '../support/server.ts';
import { chatMarkers, novaChat, sqlString } from './chat-journeys.ts';
import { parity } from './journey.ts';

interface ProjectReport {
    chatId: string;
    name: string;
    messageId: string;
    history: string;
    tabsBefore: number;
    tabsArchived: number;
    tabsRestored: number;
    promptFocused: boolean;
    createGated: boolean;
    unrelatedTabsKept: boolean;
    historyReadOnly: boolean;
    restored: boolean;
    focusReturned: boolean;
    electronProjectVisible: boolean;
}

parity('chat.project', async (run) => {
    const { databaseUrl } = JSON.parse(readFileSync(serverStateFile(), 'utf8'));
    const db = new URL(databaseUrl);
    if (db.hostname !== '127.0.0.1' || db.pathname !== '/haus_test' || db.password) {
        throw new Error('Project fixtures require the isolated test database');
    }
    const sql = (query: string) => runPsql(databaseUrl, query);
    const markers = chatMarkers();
    const names = {
        electron: 'electron-' + randomBytes(4).toString('hex'),
        nova: 'nova-' + randomBytes(4).toString('hex'),
    };
    const project = (name: string) => {
        const rows = JSON.parse(
            sql(`select coalesce(json_agg(json_build_object(
                'chatId', c.id, 'archived', c.archived_at is not null, 'kind', c.kind,
                'messages', (select coalesce(json_agg(json_build_object('id', m.id, 'content', m.content)
                    order by m.sequence), '[]') from chat_messages m where m.chat_id = c.id)
            )), '[]') from chats c join projects p on p.chat_id = c.id where c.name = ${sqlString(name)}`)
        ) as {
            chatId: string;
            archived: boolean;
            kind: string;
            messages: { id: string; content: string }[];
        }[];
        expect(rows).toHaveLength(1);
        assertOpaqueId(rows[0].chatId);
        return rows[0];
    };

    const electron = await run.electron(async (page) => {
        await openNewMenuItem(page, 'New project');
        await page.getByRole('textbox', { name: 'Project name' }).fill(names.electron);
        await page.getByRole('button', { name: 'Create', exact: true }).click();
        const composer = page.getByRole('textbox', { name: 'Message ' + names.electron });
        await expect(composer).toBeVisible({ timeout: 15_000 });
        await composer.fill(markers.electron);
        await composer.press('Enter');
        await expect(
            page.locator('[data-message-id]').getByText(markers.electron, { exact: true })
        ).toBeInViewport();
        const created = project(names.electron);
        expect(created).toMatchObject({ archived: false, kind: 'channel' });
        expect(created.messages.map((message) => message.content)).toEqual([markers.electron]);
        const row = page.getByRole('row', { exact: true, name: names.electron });
        await row.click({ button: 'right' });
        await page.getByRole('menuitem', { exact: true, name: 'Archive project' }).click();
        await expect(row).toHaveCount(0);
        expect(project(names.electron).archived).toBe(true);

        await expect(
            page.locator('[data-message-id]').getByText(markers.electron, { exact: true })
        ).toBeVisible();
        expect(await editableComposers(page, names.electron)).toBe(0);
        await page.screenshot({ path: join(run.output, 'electron-archive.png') });
        await page.getByRole('button', { name: 'Restore', exact: true }).click();
        await expect.poll(() => project(names.electron).archived).toBe(false);
        await openChannel(page, names.electron);
        await expect(
            page.getByRole('textbox', { name: 'Message ' + names.electron })
        ).toBeVisible();
        return project(names.electron);
    });

    const report = await novaChat<ProjectReport>(run, 'project', markers, {
        name: names.nova,
        marker: markers.nova,
        electronName: names.electron,
    });
    const native = project(names.nova);
    expect(native).toMatchObject({ archived: false, kind: 'channel', chatId: report.chatId });
    expect(native.messages).toEqual([{ id: report.messageId, content: markers.nova }]);
    expect(report).toMatchObject({
        name: names.nova,
        history: markers.nova,
        promptFocused: true,
        createGated: true,
        unrelatedTabsKept: true,
        historyReadOnly: true,
        restored: true,
        focusReturned: true,
        electronProjectVisible: true,
    });
    expect(report.tabsArchived).toBe(report.tabsBefore - 1);
    expect(project(names.electron)).toEqual(electron);
    for (const file of ['electron.png', 'nova-archive.png', 'nova.png']) {
        expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
    }
    return { electron, nova: native, report };
});

function editableComposers(page: Page, name: string) {
    return page
        .getByRole('textbox', { name: 'Message ' + name })
        .evaluateAll(
            (nodes) =>
                nodes.filter(
                    (node) =>
                        (node as HTMLElement).isContentEditable ||
                        (node instanceof HTMLTextAreaElement && !(node.readOnly || node.disabled))
                ).length
        );
}
