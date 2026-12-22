import { getDesktopBridge } from './desktop-bridge.ts';

export async function openExternalLink(url: string) {
    const bridge = getDesktopBridge();

    if (bridge?.browserCommand && opensInBrowserTab(url)) {
        await bridge.browserCommand({ kind: 'open', url });
        return;
    }
    await openSystemBrowserLink(url);
}

export async function openSystemBrowserLink(url: string) {
    const bridge = getDesktopBridge();
    if (bridge) {
        await bridge.openExternal(url);
    } else {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
}

export function opensInBrowserTab(url: string) {
    const { hostname, protocol } = new URL(url);
    return ['http:', 'https:'].includes(protocol) && !githubHosts.has(hostname);
}

const githubHosts = new Set(['gist.github.com', 'github.com', 'www.github.com']);
