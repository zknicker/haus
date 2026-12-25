import { getOpenLinksIn } from '../hooks/browser/open-links-preference.ts';
import { getDesktopBridge } from './desktop-bridge.ts';

export async function openExternalLink(url: string) {
    const bridge = getDesktopBridge();

    if (bridge?.browserCommand && getOpenLinksIn() === 'haus' && opensInHaus(url)) {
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

export function opensInHaus(url: string) {
    const { hostname, protocol } = new URL(url);
    return ['http:', 'https:'].includes(protocol) && !githubHosts.has(hostname);
}

const githubHosts = new Set(['gist.github.com', 'github.com', 'www.github.com']);
