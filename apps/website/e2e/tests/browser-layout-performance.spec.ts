import { installDesktopBrowserStub } from '../support/desktop-browser-stub.ts';
import { assertOpaqueId, createTestServer, openChannel } from '../support/server.ts';
import { expect, test } from '../support/test.ts';

test('desktop browser ignores unrelated DOM updates and still covers overlapping overlays', async ({
    page,
}, testInfo) => {
    await installDesktopBrowserStub(page);
    const { client, server } = await createTestServer(page, {
        displayName: 'Browser performance',
        slug: 'browser-performance',
    });
    const chatId = server.channels.find((chat) => chat.name === 'all')?.id;
    assertOpaqueId(chatId);
    await client.chat.send.mutate({
        chatId,
        serverId: server.id,
        nonce: 'browser-performance-link',
        content: '[Example](https://example.com)',
    });
    await openChannel(page, 'all');
    await page.getByRole('link', { name: 'Open Example', exact: true }).click();
    await expect(
        page.getByRole('region', { name: 'Browser: example.com', exact: true })
    ).toBeVisible();
    await expect
        .poll(() =>
            page.evaluate(
                () => (Reflect.get(window, '__browserLayout') as unknown[] | undefined)?.length ?? 0
            )
        )
        .toBe(1);

    const hostSelector = 'section[aria-label="Browser: example.com"] > div:last-child';
    await page.evaluate(async () => {
        const noise = document.createElement('div');
        noise.id = 'performance-noise';
        noise.style.cssText = 'position:fixed;left:-10000px;top:0';
        document.body.append(noise);
        for (let index = 0; index < 4; index += 1) {
            await new Promise(requestAnimationFrame);
        }
    });
    const session = await page.context().newCDPSession(page);
    let measurements = 0;
    try {
        await session.send('Debugger.enable');
        const host = `document.querySelector(${JSON.stringify(hostSelector)})`;
        const { result } = await session.send('Runtime.evaluate', {
            expression: `${host}.getBoundingClientRect`,
        });
        if (!result.objectId) {
            throw new Error('Browser host geometry method missing');
        }
        const { breakpointId } = await session.send('Debugger.setBreakpointOnFunctionCall', {
            condition: `this === ${host}`,
            objectId: result.objectId,
        });
        session.on('Debugger.paused', async ({ hitBreakpoints }) => {
            if (hitBreakpoints?.includes(breakpointId)) {
                measurements += 1;
            }
            await session.send('Debugger.resume');
        });

        await page.evaluate(
            (selector) => document.querySelector(selector)?.getBoundingClientRect(),
            hostSelector
        );
        expect(measurements).toBeGreaterThan(0);
        measurements = 0;

        await page.evaluate(async () => {
            const noise = document.querySelector('#performance-noise');
            if (!noise) {
                throw new Error('Missing unrelated DOM updates fixture');
            }
            for (let index = 0; index < 20; index += 1) {
                noise.append(document.createElement('span'));
                await new Promise(requestAnimationFrame);
                await new Promise(requestAnimationFrame);
            }
        });
    } finally {
        await session.detach();
        await page.evaluate(() => document.querySelector('#performance-noise')?.remove());
    }
    await testInfo.attach('layout-measurements', {
        body: JSON.stringify({ unrelatedUpdates: 20, measurements }),
        contentType: 'application/json',
    });
    expect(measurements).toBe(0);

    await page.evaluate(() => {
        const dialog = document.createElement('div');
        dialog.id = 'performance-overlay';
        dialog.role = 'dialog';
        dialog.style.cssText = 'position:fixed;inset:0;z-index:9999';
        document.body.append(dialog);
    });
    await expect
        .poll(() =>
            page.evaluate(
                () => (Reflect.get(window, '__browserLayout') as unknown[] | undefined)?.length ?? 0
            )
        )
        .toBe(0);
    await page.evaluate(() => document.getElementById('performance-overlay')?.remove());
    await expect
        .poll(() =>
            page.evaluate(
                () => (Reflect.get(window, '__browserLayout') as unknown[] | undefined)?.length ?? 0
            )
        )
        .toBe(1);
});

test('a transcript cannot show through the typing strip beside a web page', async ({ page }) => {
    await installDesktopBrowserStub(page);
    const { client, server } = await createTestServer(page, {
        displayName: 'Browser and chat',
        slug: 'browser-chat',
    });
    const chatId = server.channels.find((chat) => chat.name === 'all')?.id;
    assertOpaqueId(chatId);
    await client.chat.send.mutate({
        chatId,
        serverId: server.id,
        nonce: 'browser-chat-link',
        content: '[Example](https://example.com)',
    });
    await openChannel(page, 'all');
    await page.getByRole('link', { name: 'Open Example', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Browser: example.com' })).toBeVisible();

    const viewport = page.locator('[data-slot="message-scroller-viewport"]');
    const strip = page.locator('[data-slot="chat-typing"]');
    const captureOver = async (color: string) => {
        await viewport.evaluate((node, value) => {
            node.style.backgroundColor = value;
        }, color);
        return strip.screenshot({ animations: 'disabled' });
    };
    const dark = await captureOver('black');
    const light = await captureOver('white');
    expect(dark.equals(light)).toBe(true);
});
