import * as z from 'zod';
import { agentBrowserSession, runPreamble } from '../browser/agent-command.ts';
import { SystemCdpProber } from '../browser/cdp-probe.ts';
import { getBrowserService, type BrowserService } from '../browser/service.ts';
import { readTabList } from '../browser/tab-plan.ts';
import { runtimeSearchPath } from '../runtime-discovery.ts';
import { webOrigin } from './browser-targets.ts';
import { screenSocket } from './source.ts';

const targets = z.array(z.object({ id: z.string(), type: z.string(), url: z.string() }));
const response = z.object({
    id: z.number().optional(),
    result: z.unknown().optional(),
    error: z.unknown().optional(),
});

async function taggedPage(port: number, id: string, marker: string, signal: AbortSignal) {
    const socket = await screenSocket(
        new WebSocket('ws://127.0.0.1:' + port + '/devtools/page/' + id),
        signal
    );
    const { promise, resolve } = Promise.withResolvers<boolean>();
    socket.onclose = () => resolve(false);
    socket.onerror = () => resolve(false);
    socket.onmessage = (event) => {
        const result = response.safeParse(JSON.parse(String(event.data)));
        if (result.success && result.data.id === 1) {
            const found = z
                .object({ result: z.object({ value: z.literal(true) }) })
                .safeParse(result.data.result);
            resolve(found.success);
        }
    };
    socket.send(
        JSON.stringify({
            id: 1,
            method: 'Runtime.evaluate',
            params: {
                expression: 'document.documentElement.hasAttribute("' + marker + '")',
                returnByValue: true,
            },
        })
    );
    if (await promise) {
        return socket;
    }
    socket.close();
    return null;
}

export async function agentPage(root: string, agentId: string, signal: AbortSignal) {
    const service = getBrowserService();
    const executable = Bun.which('agent-browser', { PATH: runtimeSearchPath() });
    if (!service || service.root !== root || !executable) {
        throw new Error('No browser');
    }
    const session = agentBrowserSession(root, agentId);
    return service.commandQueue.run(async () => {
        signal.throwIfAborted();
        if (!service.blockedDomains) {
            throw new Error('Site restrictions unavailable');
        }
        if (service.blockedDomains.length) {
            return filteredPage(service, session, signal);
        }
        const label = service.ownedTabs.get(session)?.at(-1);
        if (!label) {
            throw new Error('No owned tab');
        }
        const { port, webSocketDebuggerUrl } = await new SystemCdpProber().attachment(
            service.contract.userDataDir
        );
        const args = ['--session', session, '--cdp', webSocketDebuggerUrl];
        const run = (command: string[]) =>
            runPreamble(executable, [...args, ...command], undefined, signal);
        const listing = () => run(['--json', 'tab', 'list']).then(readTabList);
        const known = (await listing()).find((tab) => tab.label === label);
        if (!known) {
            throw new Error('Tab closed');
        }
        if (!known.active) {
            await run(['tab', label]);
        }
        const selected = (await listing()).find((tab) => tab.active);
        const origin = webOrigin(selected?.url ?? '');
        if (!origin || selected?.label !== label || selected.tabId !== known.tabId) {
            throw new Error('Tab changed');
        }
        const marker = 'data-haus-' + crypto.randomUUID();
        await run(['eval', 'document.documentElement.setAttribute("' + marker + '","")']);
        try {
            const list = await fetch('http://127.0.0.1:' + port + '/json/list', {
                signal,
                redirect: 'error',
            });
            for (const page of targets.parse(await list.json())) {
                if (
                    page.type !== 'page' ||
                    !/^[a-f0-9]+$/iu.test(page.id) ||
                    webOrigin(page.url) !== origin
                ) {
                    continue;
                }
                const socket = await taggedPage(port, page.id, marker, signal);
                if (socket) {
                    return {
                        socket,
                        targetId: page.id,
                        origin,
                        valid: () =>
                            getBrowserService() === service &&
                            service.blockedDomains?.length === 0 &&
                            service.ownedTabs.get(session)?.at(-1) === label,
                    };
                }
            }
            throw new Error('Tab changed');
        } finally {
            await run(['eval', 'document.documentElement.removeAttribute("' + marker + '")']).catch(
                () => undefined
            );
        }
    });
}

async function filteredPage(service: BrowserService, session: string, signal: AbortSignal) {
    const chrome = service.filtered.get(session);
    if (!chrome) {
        throw new Error('No owned tab');
    }
    const { address, url, targetId } = await chrome.page();
    const origin = webOrigin(url ?? '');
    if (!origin) {
        throw new Error('Tab changed');
    }
    return {
        socket: await screenSocket(new WebSocket(address), signal),
        targetId,
        origin,
        valid: () =>
            service.filtered.get(session) === chrome &&
            chrome.active() === targetId &&
            chrome.alive(),
    };
}
