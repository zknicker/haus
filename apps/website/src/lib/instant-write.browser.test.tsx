import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../test-support/browser.fixture.ts';

interface HeldWrite {
    answer: (data: unknown) => void;
    input: unknown;
    refuse: (message: string) => void;
}

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./instant-write.fixture.tsx', import.meta.url)),
        '<div id="root" style="padding: 120px 0 0 400px"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a switch moves before the Server answers, and a quick second press wins', async () => {
    const { close, nextWrite, page } = await openPage();
    const toggle = page.getByRole('switch', { name: 'Idle compaction' });
    const shows = (checked: boolean) =>
        page.getByRole('switch', { checked }).waitFor({ timeout: 1000 });
    await toggle.press('Space');
    await shows(true);
    const first = await nextWrite();
    await toggle.press('Space');
    await shows(false);

    first.answer({ idleCompaction: true });
    const second = await nextWrite();
    expect(await toggle.isChecked()).toBe(false);
    expect([first.input, second.input]).toEqual([
        { idleCompaction: true, serverId: 'srv_1' },
        { idleCompaction: false, serverId: 'srv_1' },
    ]);
    await close();
});

test('an issue status shows at once and goes back with the message it already had', async () => {
    const { close, nextWrite, page } = await openPage();
    const status = page.getByRole('button', { name: 'Status' });
    const shows = (state: string) => status.filter({ hasText: state }).waitFor({ timeout: 1000 });
    await status.click();
    await page.getByRole('option', { name: 'In progress' }).click();
    const write = await nextWrite();
    await shows('In progress');
    expect(write.input).toMatchObject({ expectedVersion: 4, patch: { state: 'in_progress' } });

    write.refuse('Someone else changed this issue.');
    await page.getByText('Issue update failed').waitFor();
    await shows('Todo');
    await close();
});

async function openPage() {
    const api = serveHeldWrites();
    const page = await browser.newPage({ viewport: { height: 900, width: 1440 } });
    await page.goto(`${server.url.href}?api=${api.url.origin}`);
    return {
        close: async () => {
            await page.close();
            await api.stop(true);
        },
        nextWrite: api.nextWrite,
        page,
    };
}

function serveHeldWrites() {
    const arrived: HeldWrite[] = [];
    const waiting: ((write: HeldWrite) => void)[] = [];
    const headers = { 'access-control-allow-headers': '*', 'access-control-allow-origin': '*' };
    const api = Bun.serve({
        hostname: '127.0.0.1',
        port: 0,
        async fetch(request) {
            if (request.method !== 'POST') {
                return new Response(null, {
                    headers,
                    status: request.method === 'GET' ? 503 : 204,
                });
            }
            const { promise, resolve } = Promise.withResolvers<Response>();
            const write: HeldWrite = {
                answer: (data) => resolve(Response.json({ result: { data } }, { headers })),
                input: await request.json(),
                refuse: (message) =>
                    resolve(
                        Response.json(
                            { error: { code: -32_009, data: { code: 'CONFLICT' }, message } },
                            { headers, status: 409 }
                        )
                    ),
            };
            const take = waiting.shift();
            if (take) {
                take(write);
            } else {
                arrived.push(write);
            }
            return promise;
        },
    });
    return {
        nextWrite: () => {
            const write = arrived.shift();
            const { promise, resolve } = Promise.withResolvers<HeldWrite>();
            if (write) {
                resolve(write);
            } else {
                waiting.push(resolve);
            }
            return promise;
        },
        stop: (closeActive: boolean) => api.stop(closeActive),
        url: api.url,
    };
}
