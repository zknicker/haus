import * as z from 'zod';
import { SystemCdpProber } from '../browser/cdp-probe.ts';
import { getBrowserService } from '../browser/service.ts';
import { screenSocket } from './source.ts';

const created = z.object({
    id: z.literal(1),
    result: z.object({ targetId: z.string().regex(/^[a-f0-9]+$/iu) }),
});

const openTabMs = 10_000;

export async function devServerPage(root: string, port: number, signal: AbortSignal) {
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
        prepare: [
            ['Emulation.setFocusEmulationEnabled', { enabled: true }],
            [
                'Emulation.setDeviceMetricsOverride',
                { deviceScaleFactor: 1, height: 800, mobile: false, width: 1280 },
            ],
        ] satisfies [string, Record<string, unknown>][],
        socket,
        valid: () => getBrowserService() === service,
    };
}

async function openBackgroundTab(browserUrl: string, url: string) {
    const browser = await screenSocket(new WebSocket(browserUrl), AbortSignal.timeout(openTabMs));
    const { promise, reject, resolve } = Promise.withResolvers<string>();
    browser.onclose = () => reject(new Error('Chrome closed before the tab opened.'));
    browser.onmessage = (event) => {
        const reply = created.safeParse(JSON.parse(String(event.data)));
        if (reply.success) {
            resolve(reply.data.result.targetId);
        } else {
            reject(new Error('Chrome did not open a tab.'));
        }
    };
    browser.send(
        JSON.stringify({ id: 1, method: 'Target.createTarget', params: { background: true, url } })
    );
    try {
        return await promise;
    } finally {
        browser.close();
    }
}
