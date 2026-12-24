import type { LiveSize } from '@haus/api';
import * as z from 'zod';
import { SystemCdpProber } from '../browser/cdp-probe.ts';
import { getBrowserService } from '../browser/service.ts';
import { screenSocket } from './source.ts';

const created = z.object({ targetId: z.string().regex(/^[a-f0-9]+$/iu) });
const viewport = z.object({ clientWidth: z.number() });
const layout = z.object({ cssLayoutViewport: viewport, layoutViewport: viewport });

const openTabMs = 10_000;
const defaultSize: LiveSize = { height: 800, scale: 1, width: 1280 };

export async function devServerPage(
    root: string,
    { port, size = defaultSize }: { port: number; size?: LiveSize },
    signal: AbortSignal
) {
    const service = getBrowserService();
    if (!service || service.root !== root) {
        throw new Error('No browser');
    }
    const chrome = await new SystemCdpProber().attachment(service.contract.userDataDir);
    const address = `127.0.0.1:${chrome.port}`;
    const url = `http://localhost:${port}/`;
    const targetId = await openBackgroundTab(chrome.webSocketDebuggerUrl, url);
    const closeTab = () => {
        fetch(`http://${address}/json/close/${targetId}`).catch((cause: unknown) => {
            console.error(
                `The tab for ${url} was not closed: ${cause instanceof Error ? cause.message : cause}`
            );
        });
    };
    if (signal.aborted) {
        closeTab();
    }
    signal.throwIfAborted();
    signal.addEventListener('abort', closeTab, { once: true });
    const socket = await screenSocket(
        new WebSocket(`ws://${address}/devtools/page/${targetId}`),
        signal
    );
    return {
        origin: new URL(url).origin,
        ownTab: { displayScale: await readDisplayScale(socket), size },
        socket,
        valid: () => getBrowserService() === service,
    };
}

async function openBackgroundTab(browserUrl: string, url: string) {
    const browser = await screenSocket(new WebSocket(browserUrl), AbortSignal.timeout(openTabMs));
    try {
        const { targetId } = await ask(browser, created, 'Target.createTarget', {
            background: true,
            url,
        });
        return targetId;
    } finally {
        browser.close();
    }
}

async function readDisplayScale(socket: WebSocket) {
    const { cssLayoutViewport, layoutViewport } = await ask(
        socket,
        layout,
        'Page.getLayoutMetrics',
        {}
    );
    const ratio = layoutViewport.clientWidth / cssLayoutViewport.clientWidth;
    return Math.round(ratio * 100) / 100 || 1;
}

async function ask<Result>(
    socket: WebSocket,
    result: z.ZodType<Result>,
    method: string,
    params: Record<string, unknown>
) {
    const { promise, reject, resolve } = Promise.withResolvers<Result>();
    socket.onclose = () => reject(new Error(`Chrome closed before it answered ${method}.`));
    socket.onmessage = (event) => {
        const reply = z
            .object({ id: z.literal(1), result })
            .safeParse(JSON.parse(String(event.data)));
        if (reply.success) {
            resolve(reply.data.result);
        } else {
            reject(new Error(`Chrome did not answer ${method}.`));
        }
    };
    socket.send(JSON.stringify({ id: 1, method, params }));
    return await promise;
}
