import * as React from 'react';
import { clickPane } from '../../features/shell/desktop-open-clicks.ts';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { type OpenGesture, openIntentFromEvent } from '../desktop-panes/open-gesture.ts';
import type { PaneSide } from '../desktop-panes/panes-model.ts';
import { getOpenLinksIn } from './open-links-preference.ts';

export interface WebLinkOpen {
    from: PaneSide | null;
    gesture: OpenGesture;
    url: string;
}

export function useBrowserWorkspaceLinks(open: (request: WebLinkOpen) => void) {
    React.useEffect(() => {
        const bridge = getDesktopBridge();
        if (!bridge?.browserCommand) {
            return;
        }
        const onClick = (event: MouseEvent) => {
            const request = webLinkOpen(event, document.baseURI);
            if (!request) {
                return;
            }
            event.preventDefault();
            if (getOpenLinksIn() === 'browser') {
                bridge.openExternal(request.url).catch(() => open(request));
                return;
            }
            open(request);
        };
        document.addEventListener('click', onClick);
        document.addEventListener('auxclick', onClick);
        return () => {
            document.removeEventListener('click', onClick);
            document.removeEventListener('auxclick', onClick);
        };
    }, [open]);
}

export function webLinkOpen(
    event: Pick<
        MouseEvent,
        'button' | 'ctrlKey' | 'defaultPrevented' | 'metaKey' | 'shiftKey' | 'target' | 'type'
    >,
    base: string
) {
    const button = event.type === 'click' ? 0 : 1;
    if (event.defaultPrevented || event.button !== button) {
        return null;
    }
    const anchor = (event.target as Partial<Element> | null)?.closest?.('a[href]');
    const href = anchor?.getAttribute('href');
    if (!(anchor && href)) {
        return null;
    }
    const url = URL.parse(href, base);
    if (
        !(url && ['http:', 'https:'].includes(url.protocol)) ||
        (anchor.getAttribute('target') !== '_blank' && url.origin === new URL(base).origin)
    ) {
        return null;
    }
    return {
        from: clickPane(event),
        gesture: openIntentFromEvent(event),
        url: url.href,
    } satisfies WebLinkOpen | null;
}
