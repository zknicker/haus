import { expect, test } from 'bun:test';
import * as z from 'zod';
import { SystemCdpProber } from '../browser/cdp-probe.ts';
import { detectChromeApplications } from '../browser/chrome-detection.ts';
import { disconnectBrowserService } from '../browser/service.ts';
import { makeDaemonRuntime } from '../daemon-runtime.ts';
import { streamPage } from './browser.ts';
import { connectHeadlessChrome } from './dev-server-page.fixture.ts';
import { screenSocket } from './source.ts';

function html(script: string) {
    return new Response(`<!doctype html><body><input autofocus><script>${script}</script>`, {
        headers: { 'content-type': 'text/html' },
    });
}

async function openTab(port: number, url: URL) {
    const response = await fetch(`http://127.0.0.1:${port}/json/new?${url}`, { method: 'PUT' });
    return z
        .object({ id: z.string(), webSocketDebuggerUrl: z.string() })
        .parse(await response.json());
}

async function watch(tab: Awaited<ReturnType<typeof openTab>>, origin: string) {
    const controller = new AbortController();
    const { signal } = controller;
    const socket = await screenSocket(new WebSocket(tab.webSocketDebuggerUrl), signal);
    const origins: string[] = [];
    let next = Promise.withResolvers<string>();
    const source = streamPage(
        {
            signal,
            fail(reason) {
                if (!signal.aborted) {
                    next.resolve(reason);
                }
            },
            frame(frame) {
                if (frame.origin && origins.at(-1) !== frame.origin) {
                    origins.push(frame.origin);
                    next.resolve(frame.origin);
                }
            },
        },
        { socket, origin, valid: () => true, targetId: tab.id },
        'Tab closed'
    );
    return {
        [Symbol.dispose]: () => controller.abort(),
        origins,
        input: source.input,
        click() {
            const point = { kind: 'pointer', button: 0, x: 0.5, y: 0.5 } as const;
            source.input({ ...point, buttons: 1, phase: 'down' });
            source.input({ ...point, buttons: 0, phase: 'up' });
        },
        async expectOrigin(expected: string) {
            if (origins.at(-1) !== expected) {
                expect(await next.promise).toBe(expected);
            }
            next = Promise.withResolvers<string>();
        },
    };
}

const applications = await detectChromeApplications();
test.each(applications.slice(0, 1))(
    'Live follows only the sign-in popup, including after reconnect, then returns input to the opener',
    async (application) => {
        const runtime = makeDaemonRuntime();
        const chrome = await connectHeadlessChrome(application, 1, runtime);
        using unrelated = Bun.serve({ port: 0, fetch: () => html('') });
        using login = Bun.serve({
            port: 0,
            fetch: () =>
                html(
                    "onclick = () => { if (document.querySelector('input').value === 'hello') window.close() }"
                ),
        });
        using site = Bun.serve({
            port: 0,
            fetch: () =>
                html(`onclick = () => {
                    const popup = window.open('about:blank', 'signin', 'popup,width=400,height=500');
                    popup.location = '${login.url}';
                }`),
        });
        try {
            const { port } = await new SystemCdpProber().attachment(chrome.browserRoot);
            const tab = await openTab(port, site.url);
            {
                using live = await watch(tab, site.url.origin);
                await live.expectOrigin(site.url.origin);
                await openTab(port, unrelated.url);
                live.click();
                await live.expectOrigin(login.url.origin);
                expect(live.origins).toEqual([site.url.origin, login.url.origin]);
            }
            using reopened = await watch(tab, site.url.origin);
            await reopened.expectOrigin(login.url.origin);
            reopened.input({ kind: 'text', text: 'hello' });
            reopened.click();
            await reopened.expectOrigin(site.url.origin);
            reopened.click();
            await reopened.expectOrigin(login.url.origin);
            expect(reopened.origins).not.toContain(unrelated.url.origin);
        } finally {
            await disconnectBrowserService();
            await chrome.close();
            await runtime.dispose();
        }
    }
);
