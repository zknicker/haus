import { getDesktopBridge } from './desktop-bridge.ts';

export async function openExternalLink(url: string) {
    const bridge = getDesktopBridge();

    if (bridge?.browserCommand && ['http:', 'https:'].includes(new URL(url).protocol)) {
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
