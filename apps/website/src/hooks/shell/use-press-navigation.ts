import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useLatestCallback } from '../use-latest-callback.ts';

export function usePressNavigation(href: string | undefined, onPress?: () => void) {
    return usePressNavigationWith(useNavigate(), href, onPress);
}

export function usePressNavigationWith(
    navigate: PressNavigation['navigate'],
    href: string | undefined,
    onPress?: () => void
) {
    const readPress = useLatestCallback(() => ({ href, navigate, onPress }));
    const pressed = React.useRef(false);
    const unbind = React.useRef<(() => void) | null>(null);
    return React.useCallback(
        (element: HTMLElement | null) => {
            unbind.current?.();
            unbind.current = element ? bindPressNavigation(element, readPress, pressed) : null;
        },
        [readPress]
    );
}

interface PressNavigation {
    href: string | undefined;
    navigate: (href: string, options?: { flushSync?: boolean }) => void;
    onPress?: (() => void) | undefined;
}

export function bindPressNavigation(
    element: Pick<EventTarget, 'addEventListener' | 'removeEventListener'>,
    readPress: () => PressNavigation,
    pressed: { current: boolean }
) {
    const handlePointerDown = (event: Event) => {
        pressed.current = false;
        const { href: target, navigate, onPress } = readPress();
        if (
            !(target && isPlainPrimaryPress(event as PointerEvent)) ||
            startsOnNestedButton(event, element)
        ) {
            return;
        }
        pressed.current = true;
        onPress?.();
        navigate(target, { flushSync: true });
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
