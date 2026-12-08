import type { DesktopTabCommands } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import type { TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import {
    openIntentFromEvent,
    opensPlaceAttribute,
} from '../../hooks/desktop-tabs/tab-open-gesture.ts';

export function newTabLink(
    event: MouseEvent,
    serverPath: string
): { background: boolean; location: TabLocation } | null {
    const gesture = openIntentFromEvent(event);
    if (event.defaultPrevented || gesture === 'auto') {
        return null;
    }
    if (event.type === 'auxclick' && event.button !== 1) {
        return null;
    }
    const path = inServerLinkPath(event.target, serverPath, event.type === 'auxclick');
    return path
        ? { background: gesture === 'backgroundTab', location: { kind: 'app', path } }
        : null;
}

export function openNewTabLink(
    tabs: Pick<DesktopTabCommands, 'openTab'>,
    link: { background: boolean; location: TabLocation },
    fromTabId: string | null
) {
    tabs.openTab(fromTabId, link.location, { background: link.background });
}

export function clickTabId(event: Pick<Event, 'target'>): string | null {
    const target = event.target as Partial<Element> | null;
    const frame = target?.closest?.('[data-desktop-tab-id], [data-source-tab-id]') ?? null;
    return (
        frame?.getAttribute('data-desktop-tab-id') ??
        frame?.getAttribute('data-source-tab-id') ??
        null
    );
}

export function relayPlaceClick(
    event: Pick<MouseEvent, 'button' | 'preventDefault' | 'target' | 'type'>
): boolean {
    const place = event.type === 'auxclick' && event.button === 1 ? placeTarget(event) : null;
    if (!place) {
        return false;
    }
    event.preventDefault();
    place.click();
    return true;
}

export function preventsMiddlePress(event: Pick<MouseEvent, 'button'>): boolean {
    return event.button === 1;
}

function inServerLinkPath(
    target: EventTarget | null,
    serverPath: string,
    items = true
): string | null {
    const element = target as Partial<Element> | null;
    const link = element?.closest?.(items ? 'a[href], [data-href]' : 'a[href]') ?? null;
    const href = link?.getAttribute('href') ?? link?.getAttribute('data-href') ?? '';
    const path = href.startsWith('#/') ? href.slice(1) : href.startsWith('/') ? href : null;
    return path && inServerPath(path, serverPath) ? path : null;
}

function placeTarget(event: Pick<Event, 'target'>): HTMLElement | null {
    const target = event.target as Partial<Element> | null;
    return target?.closest?.<HTMLElement>(`[${opensPlaceAttribute}]`) ?? null;
}

export function inServerPath(path: string, serverPath: string) {
    const pathname = path.split(/[?#]/u)[0] ?? '';
    return pathname === serverPath || pathname.startsWith(`${serverPath}/`);
}
