import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { nova, parity, type Run, setupPeer } from './journey.ts';

parity('shell.tabs', async (run) => {
    const draft = `Electron ${randomUUID()}`;
    const { output } = run;
    const { fixture, electron } = await run.electron(async (page, app) => {
        const window = await app.browserWindow(page);
        const focused = async () =>
            (await window.evaluate((win) => win.isFocused() && win.isVisible())) &&
            (await page.evaluate(
                () => document.visibilityState === 'visible' && document.hasFocus()
            ));
        await app.evaluate(({ app: desktop }) => desktop.focus());
        await window.evaluate((win) => win.focus());
        await openChannel(page, 'all');
        const composer = page.getByRole('textbox', { name: 'Message all' });
        await expect(composer).toBeVisible();

        const fixture = await setupPeer();
        const { cursor, tip, send } = fixture;
        const before = tip();
        expect(before).toBeGreaterThan(0);
        await expect.poll(cursor).toBe(before);
        await composer.fill(draft);
        await page
            .getByRole('row', { name: 'product', exact: true })
            .click({ modifiers: ['Shift'] });
        const tabs = page
            .getByRole('navigation', { name: 'Tabs', exact: true })
            .locator('.workspace-tab');
        await expect(tabs).toHaveCount(2);
        await expect(tabs.nth(1)).toHaveAttribute('data-active', 'true');
        await expect(page.getByRole('textbox', { name: 'Message product' })).toBeVisible();
        await openChannel(page, 'automations');
        await expect(page.getByRole('textbox', { name: 'Message automations' })).toBeVisible();
        await page.getByRole('button', { name: 'Back', exact: true }).click();
        await expect(page.getByRole('textbox', { name: 'Message product' })).toBeVisible();
        await expect(tabs).toHaveCount(2);
        await expect(tabs.nth(1)).toHaveAttribute('data-active', 'true');
        await expect(
            tabs.nth(1).getByRole('button', { name: 'product', exact: true })
        ).toBeVisible();
        await expect(composer).toBeHidden();
        await expect
            .poll(focused, { message: 'Keep Electron foregrounded in an unlocked Mac session' })
            .toBe(true);
        const message = await send(`Peer ${randomUUID()}`);
        expect(message.sequence).toBe(before + 1);
        const all = page.getByRole('row', { name: 'all', exact: true });
        const badge = all.getByRole('img', { name: /unread/ });
        await expect(badge).toHaveAccessibleName('1 unread');
        await expect(badge).toBeInViewport();
        expect(await focused()).toBe(true);
        await page.screenshot({ path: join(output, 'electron-hidden.png') });
        const hidden = cursor();
        expect(hidden).toBe(before);
        await tabs.nth(0).getByRole('button', { name: 'all', exact: true }).click();
        await expect(tabs.nth(0)).toHaveAttribute('data-active', 'true');
        await expect(composer).toHaveText(draft);
        const row = page.getByText(message.content, { exact: true });
        await expect(row).toBeInViewport();
        expect(
            await row.evaluate((node) =>
                node.closest('[data-message-id]')?.getAttribute('data-message-id')
            )
        ).toBe(message.id);
        expect(await focused(), 'Keep Electron foregrounded during reveal').toBe(true);
        await expect(all.locator('.row-unread')).toHaveCount(0);
        expect(await focused()).toBe(true);
        await expect.poll(cursor).toBe(message.sequence);

        return { fixture, electron: { before, hidden, read: cursor(), messageId: message.id } };
    });
    const native = await compareTabs(run, fixture, draft);
    expect(fixture.sql(`select count(*) from chat_messages where content='${draft}'`)).toBe('0');
    return { chatId: fixture.chatId, draft, electron, nova: native };
});

async function compareTabs(
    run: Run,
    fixture: Awaited<ReturnType<typeof setupPeer>>,
    draft: string
) {
    const { output } = run;
    const { chatId, cursor, tip, send } = fixture;
    const incoming = `Nova ${randomUUID()}`;
    const controller = new AbortController();
    const wait = (name: string) => {
        const path = join(output, name);
        return expect
            .poll(() => (existsSync(path) ? readFileSync(path, 'utf8') : null), { timeout: 15_000 })
            .toBe(chatId);
    };
    const before = tip();
    const deliver = async () => {
        await wait('tabs-ready');
        controller.signal.throwIfAborted();
        expect(cursor()).toBe(before);
        const message = await send(incoming);
        expect(message.sequence).toBe(before + 1);
        await wait('tabs-unread');
        controller.signal.throwIfAborted();
        const hidden = cursor();
        expect(hidden).toBe(before);
        writeFileSync(join(output, 'tabs-reveal'), chatId);
        return { message, hidden };
    };
    try {
        const [, { message, hidden }] = await Promise.all([
            nova(run, 'tabs', draft, incoming, controller.signal),
            deliver(),
        ]);
        await expect.poll(cursor).toBe(message.sequence);
        expect(tip()).toBe(message.sequence);
        expect(JSON.parse(readFileSync(join(output, 'nova.json'), 'utf8'))).toEqual({
            chatId,
            draft,
            tabs: ['all', 'product'],
            active: 'all',
            unread: 0,
            messageId: message.id,
        });
        for (const file of ['nova-hidden.png', 'nova.png']) {
            expect(statSync(join(output, file)).size).toBeGreaterThan(0);
        }
        return { before, hidden, read: cursor(), messageId: message.id };
    } finally {
        controller.abort();
    }
}
