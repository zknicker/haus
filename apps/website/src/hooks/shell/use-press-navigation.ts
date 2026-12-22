import * as React from 'react';
import { useNavigate } from 'react-router-dom';

export function usePressNavigation(href: string | undefined, onPress?: () => void) {
    return usePressNavigationWith(useNavigate(), href, onPress);
}

export function usePressNavigationWith(
    navigate: PressNavigation['navigate'],
    href: string | undefined,
    onPress?: () => void
) {
    const latest = React.useRef<PressNavigation>({ href, navigate, onPress });
    const pressed = React.useRef(false);

    React.useLayoutEffect(() => {
        latest.current = { href, navigate, onPress };
    });

    const unbind = React.useRef<(() => void) | null>(null);
    return React.useCallback((element: HTMLElement | null) => {
        unbind.current?.();
        unbind.current = element ? bindPressNavigation(element, latest, pressed) : null;
    }, []);
}

interface PressNavigation {
    href: string | undefined;
    navigate: (href: string, options?: { flushSync?: boolean }) => void;
    onPress?: (() => void) | undefined;
}

export function bindPressNavigation(
    element: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
    latest: { readonly current: PressNavigation },
    pressed: { current: boolean }
) {
    const handlePointerDown = (event: Event) => {
        pressed.current = false;
        const target = latest.current.href;
        if (
            !(target && isPlainPrimaryPress(event as PointerEvent)) ||
            startsOnNestedButton(event, element)
        ) {
            return;
        }
        pressed.current = true;
        latest.current.onPress?.();
        latest.current.navigate(target, { flushSync: true });
    };
    const handleClick = (event: Event) => {
        if (!pressed.current || (event as MouseEvent).detail === 0) {
            return;
        }
        pressed.current = false;
        event.preventDefault();
        event.stopPropagation();
    };
    element.addEventListener('pointerdown', handlePointerDown);
    element.addEventListener('click', handleClick);
    return () => {
        element.removeEventListener('pointerdown', handlePointerDown);
        element.removeEventListener('click', handleClick);
    };
}

export type PressGesture = Pick<
    PointerEvent,
    | 'altKey'
    | 'button'
    | 'ctrlKey'
    | 'defaultPrevented'
    | 'isPrimary'
    | 'metaKey'
    | 'pointerType'
    | 'shiftKey'
>;

function startsOnNestedButton(event: Event, element: object) {
    const button = (event.target as Partial<Element> | null)?.closest?.('button');
    return Boolean(button) && button !== element;
}

export function isPlainPrimaryPress(event: PressGesture) {
    return (
        event.pointerType === 'mouse' &&
        event.isPrimary &&
        event.button === 0 &&
        !event.defaultPrevented &&
        !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
    );
}
