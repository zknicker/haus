import type { DesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import {
    type OpenGesture,
    openIntentFromEvent,
    opensPlaceAttribute,
} from '../../hooks/desktop-panes/open-gesture.ts';
import { openWithGesture } from '../../hooks/desktop-panes/pane-navigation.ts';
import type { PaneSide } from '../../hooks/desktop-panes/panes-model.ts';

export function elsewhereLink(event: MouseEvent, serverPath: string) {
    const gesture = openIntentFromEvent(event);
    if (event.defaultPrevented || gesture === 'auto') {
        return null;
    }
    if (event.type === 'auxclick' && event.button !== 1) {
        return null;
    }
    const path = inServerLinkPath(event.target, serverPath, event.type === 'auxclick');
    return path ? { gesture, path } : null;
}

export function openElsewhereLink(
    panes: Pick<DesktopPaneCommands, 'open' | 'openInNewWindow' | 'openOnRight'>,
    link: { gesture: OpenGesture; path: string }
) {
    openWithGesture(panes, null, { kind: 'app', path: link.path }, link.gesture);
}

export function clickPane(event: Pick<Event, 'target'>) {
    const target = event.target as Partial<Element> | null;
    const pane = target?.closest?.('[data-desktop-pane]')?.getAttribute('data-desktop-pane');
    return (pane === 'primary' || pane === 'secondary' ? pane : null) satisfies PaneSide | null;
}

export function relayPlaceClick(
    event: Pick<MouseEvent, 'button' | 'preventDefault' | 'target' | 'type'>
) {
    const place = event.type === 'auxclick' && event.button === 1 ? placeTarget(event) : null;
    if (!place) {
        return false;
    }
    event.preventDefault();
    place.click();
    return true;
}

export function preventsMiddlePress(event: Pick<MouseEvent, 'button'>) {
    return event.button === 1;
}

function inServerLinkPath(target: EventTarget | null, serverPath: string, items = true) {
    const element = target as Partial<Element> | null;
    const link = element?.closest?.(items ? 'a[href], [data-href]' : 'a[href]') ?? null;
    const href = link?.getAttribute('href') ?? link?.getAttribute('data-href') ?? '';
    const path = href.startsWith('#/') ? href.slice(1) : href.startsWith('/') ? href : null;
    return path && inServerPath(path, serverPath) ? path : null;
}

function placeTarget(event: Pick<Event, 'target'>) {
    const target = event.target as Partial<Element> | null;
    return target?.closest?.<HTMLElement>(`[${opensPlaceAttribute}]`) ?? null;
}

export function inServerPath(path: string, serverPath: string) {
    const pathname = path.split(/[?#]/u)[0] ?? '';
    return pathname === serverPath || pathname.startsWith(`${serverPath}/`);
}
