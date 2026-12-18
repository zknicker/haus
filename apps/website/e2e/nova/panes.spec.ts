import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { nova, parity, setupPeer } from './journey.ts';

const title = 'Haus field notes';

parity('shell.panes', async (run) => {
    const draft = `Electron ${randomUUID()}`;
    const id = randomUUID();
    const port = Number(execFileSync('dev-port', ['2'], { encoding: 'utf8' }));
    const url = `http://127.0.0.1:${port}/${id}`;
    let loads = 0;
    const server = createServer((req, res) => {
        if (req.url !== `/${id}` || req.method !== 'GET') {
            res.writeHead(404).end();
            return;
        }
        loads++;
        res.writeHead(200, {
            'content-type': 'text/html; charset=utf-8',
            'cache-control': 'no-store',
        });
        res.end(`<!doctype html><title>${title}</title>
            <style>body {margin:10%;background:#f8f4ea;color:#153b37;font:18px system-ui}
            h1 {font:48px Georgia} header {border-top:8px solid #ff6541;padding-top:12px;font-weight:bold}</style>
            <header>HAUS / 01</header><h1>${title}</h1><p>A page beside the conversation.</p>`);
    });
    server.listen(port, '127.0.0.1');
    await once(server, 'listening');
    try {
        const { fixture, message, left } = await run.electron(async (page, app) => {
            await openChannel(page, 'all');
            const composer = page.getByRole('textbox', { name: 'Message all' });
            await expect(composer).toBeVisible({ timeout: 15_000 });
            const fixture = await setupPeer();
            const message = await fixture.send(url);
            const link = page.locator(`[data-message-id="${message.id}"] a[href="${url}"]`);
            await expect(link).toBeInViewport();
            await composer.fill(draft);
            await link.click();
            const tabs = (side: string) =>
                page
                    .getByRole('navigation', { name: `${side} pane tabs` })
                    .locator('.workspace-tab');
            const right = tabs('Right');
            await expect(right).toHaveText(title);
            const view = () =>
                app.evaluate(({ BrowserWindow, WebContentsView }, target) => {
                    const visible = BrowserWindow.getAllWindows()[0]?.contentView.children.filter(
                        (child) =>
                            child instanceof WebContentsView &&
                            child.getVisible() &&
                            child.webContents.getURL() === target
                    );
                    const pane = visible?.[0];
                    if (visible?.length !== 1 || !(pane instanceof WebContentsView)) {
                        return null;
                    }
                    return {
                        id: pane.webContents.id,
                        title: pane.webContents.getTitle(),
                        bounds: pane.getBounds(),
                    };
                }, url);
            await expect.poll(view).toMatchObject({ title });
            const initial = await view();
            if (!initial) {
                throw new Error('Missing right pane');
            }
            const left: string[] = [];

            const check = async (name: string) => {
                const source = page.getByRole('textbox', { name: `Message ${name}` });
                await expect(source).toBeVisible();
                await expect(source).toHaveText(name === 'all' ? draft : '');
                await expect(tabs('Left')).toHaveText(name);
                await expect(right).toHaveText(title);
                const pane = await view();
                expect(pane?.id).toBe(initial.id);
                const bounds = await source.boundingBox();
                if (!pane || !bounds) {
                    throw new Error('Missing split pane');
                }
                expect(pane.bounds.x).toBeGreaterThanOrEqual(bounds.x + bounds.width - 1);
                expect(pane.bounds.width).toBeGreaterThan(0);
                expect(pane.bounds.height).toBeGreaterThan(0);
                expect(loads).toBe(1);
                left.push(name);
                return pane.bounds;
            };
            await check('all');
            await openChannel(page, 'product');
            const capture = async (channel: string, image: string) => {
                const bounds = await check(channel);
                const size = await page.evaluate(() => ({
                    width: innerWidth,
                    height: innerHeight,
                }));
                const png = await app.evaluate(async ({ webContents }, viewId) => {
                    const content = webContents.fromId(viewId);
                    if (!content) {
                        throw new Error('Missing right pane');
                    }
                    const frame = await content.capturePage();
                    if (frame.isEmpty()) {
                        throw new Error('Empty page capture');
                    }
                    return frame.toPNG().toString('base64');
                }, initial.id);
                writeFileSync(join(run.output, image), Buffer.from(png, 'base64'));
                return { channel, image, bounds, size };
            };
            const product = await capture('product', 'electron-page-product.png');
            await page.screenshot({ path: join(run.output, 'electron-product.png') });
            await page.getByRole('button', { name: 'Back', exact: true }).click();
            const all = await capture('all', 'electron-page.png');
            writeFileSync(join(run.output, 'electron-frames.json'), JSON.stringify([product, all]));
            return { fixture, message, left };
        });
        const { chatId, sql } = fixture;
        const electron = { chatId, messageId: message.id, draft, url, title, left };
        writeFileSync(join(run.output, 'electron.json'), JSON.stringify(electron));
        expect(loads).toBe(1);
        await nova(run, 'panes', draft, `Nova ${id}`, AbortSignal.timeout(30_000));
        expect(loads).toBe(2);
        expect(JSON.parse(readFileSync(join(run.output, 'nova.json'), 'utf8'))).toEqual(electron);
        for (const file of ['nova-product.png', 'nova.png']) {
            expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
        }
        expect(
            sql(`select chat_id, id from chat_messages where content in ('${draft}','${url}')`)
        ).toBe(`${chatId}|${message.id}`);
        await nova(run, 'restore-panes', draft, `Nova ${id}`, AbortSignal.timeout(30_000));
        expect(loads).toBe(3);
        return { ...electron, loads, novaRelaunched: true };
    } finally {
        server.close();
    }
});
