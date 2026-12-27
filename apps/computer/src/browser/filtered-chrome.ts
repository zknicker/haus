import * as z from 'zod';
import { textResult } from '../invocations/operation.ts';
import { screenSocket } from '../live/source.ts';
import { siteFilter } from './site-filter.ts';
import { tabEndpoint } from './tab-endpoint.ts';
import { planBrowserInvocation } from './tab-plan.ts';

const reply = z.object({
    id: z.number(),
    result: z.unknown().optional(),
    error: z.unknown().optional(),
});
const pages = z.object({
    targetInfos: z.array(
        z.object({
            browserContextId: z.string().optional(),
            type: z.string(),
            targetId: z.string(),
            url: z.string(),
        })
    ),
});
const pageCommands = new Set([
    'open',
    'goto',
    'navigate',
    'visit',
    'go',
    'back',
    'forward',
    'reload',
    'snapshot',
    'read',
    'screenshot',
    'pdf',
    'get',
    'is',
    'eval',
    'click',
    'dblclick',
    'focus',
    'hover',
    'tap',
    'type',
    'fill',
    'press',
    'keyboard',
    'mouse',
    'scroll',
    'scrollintoview',
    'select',
    'check',
    'uncheck',
    'drag',
    'upload',
    'wait',
    'find',
    'dialog',
    'frame',
    'console',
    'errors',
    'keydown',
    'keyup',
    'highlight',
    'download',
]);

function channel(socket: WebSocket) {
    let id = 0;
    const calls = new Map<number, ReturnType<typeof Promise.withResolvers<unknown>>>();
    socket.onmessage = (event) => {
        const parsed = reply.safeParse(JSON.parse(String(event.data)));
        if (!parsed.success) {
            return;
        }
        const msg = parsed.data;
        const call = calls.get(msg.id);
        calls.delete(msg.id);
        if (msg.error) {
            call?.reject(new Error('Chrome could not access this isolated tab.'));
        } else {
            call?.resolve(msg.result);
        }
    };
    socket.onclose = () => {
        for (const call of calls.values()) {
            call.reject(new Error('Chrome session ended.'));
        }
        calls.clear();
    };
    return async (method: string, params: Record<string, unknown> = {}) => {
        const request = ++id;
        const call = Promise.withResolvers<unknown>();
        calls.set(request, call);
        const timeout = setTimeout(() => call.reject(new Error('Chrome did not respond.')), 5000);
        try {
            socket.send(JSON.stringify({ id: request, method, params }));
            return await call.promise;
        } finally {
            clearTimeout(timeout);
            calls.delete(request);
        }
    };
}

export async function filteredChrome(endpoint: string, blocked: readonly string[]) {
    const filter = await siteFilter(blocked);
    const socket = new WebSocket(endpoint);
    socket.addEventListener('close', filter.close, { once: true });
    try {
        const opening = new AbortController();
        const timer = setTimeout(() => opening.abort(), 5000);
        try {
            await screenSocket(socket, opening.signal);
        } finally {
            clearTimeout(timer);
        }
        const send = channel(socket);
        const context = z.object({ browserContextId: z.string() }).parse(
            await send('Target.createBrowserContext', {
                disposeOnDetach: true,
                proxyServer: filter.proxyServer,
                proxyBypassList: '<-loopback>',
            })
        );
        return filteredTabs(socket, send, context.browserContextId, endpoint);
    } catch (error) {
        socket.close();
        filter.close();
        throw error;
    }
}

function filteredTabs(
    socket: WebSocket,
    send: ReturnType<typeof channel>,
    browserContextId: string,
    endpoint: string
) {
    const targets = new Map<string, string>();
    let labels: readonly string[] = [];
    const relay = tabEndpoint(endpoint, (id) => [...targets.values()].includes(id));
    socket.addEventListener(
        'close',
        () => {
            void relay.close();
        },
        { once: true }
    );
    const active = () => targets.get(labels.at(-1) ?? '');
    async function list() {
        const { targetInfos } = pages.parse(await send('Target.getTargets'));
        const tabs = targetInfos.filter(
            (page) => page.type === 'page' && page.browserContextId === browserContextId
        );
        labels = labels.filter((label) => tabs.some((tab) => tab.targetId === targets.get(label)));
        return labels.map((label) => ({
            label,
            tabId: label,
            active: label === labels.at(-1),
            url: tabs.find((tab) => tab.targetId === targets.get(label))?.url,
        }));
    }
    const address = (id: string) => new URL('/devtools/page/' + id, endpoint).href;
    async function create(label: string) {
        const { targetId } = z
            .object({ targetId: z.string() })
            .parse(await send('Target.createTarget', { browserContextId, url: 'about:blank' }));
        targets.set(label, targetId);
        labels = [...labels, label];
    }
    async function prepare(args: string[]) {
        const live = await list();
        const { runArgs, nextTabs, preambleArgs } = planBrowserInvocation(args, labels, live);
        if (runArgs[0] === 'tab' && runArgs[1] === 'list') {
            return { result: textResult('completed', JSON.stringify(live)) };
        }
        if (runArgs[0] === 'tab' && runArgs[1] === 'close') {
            const label = runArgs[2] ?? '';
            await send('Target.closeTarget', { targetId: targets.get(label) });
            targets.delete(label);
            labels = nextTabs;
            return { result: textResult('completed', 'Closed ' + label) };
        }
        const opening = runArgs[0] === 'tab' && runArgs[1] === 'new';
        const command =
            opening && runArgs.length > 4
                ? ['open', ...runArgs.slice(4)]
                : runArgs[0] === 'tab'
                  ? ['get', 'url']
                  : runArgs;
        if (!pageCommands.has(command[0] ?? '')) {
            throw new Error('Use a single page command in this isolated Chrome session.');
        }
        const label = nextTabs.at(-1);
        if (label && (opening || preambleArgs)) {
            await create(label);
        }
        labels = nextTabs;
        const id = active();
        if (!id) {
            throw new Error('Open a new tab.');
        }
        return {
            args: ['--session', 'haus-' + id.slice(0, 20), '--cdp', relay.address(id), ...command],
        };
    }
    return {
        prepare,
        active,
        endpoint,
        alive: () => socket.readyState === WebSocket.OPEN,
        close: () => socket.close(),
        async page() {
            const live = await list();
            const targetId = active();
            if (!targetId) {
                throw new Error('No owned tab');
            }
            return { url: live.at(-1)?.url, targetId, address: address(targetId) };
        },
    };
}
export type FilteredChrome = Awaited<ReturnType<typeof filteredChrome>>;
