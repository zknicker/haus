export type OpenGesture = 'auto' | 'backgroundTab' | 'newTab';

export interface OpenGestureEvent {
    button?: number;
    ctrlKey: boolean;
    metaKey: boolean;
    shiftKey?: boolean;
    type?: string;
}

export const openIntentFromEvent: (event: OpenGestureEvent | null | undefined) => OpenGesture = (
    event
) => {
    if (!event) {
        return 'auto' satisfies OpenGesture;
    }
    const background = event.button === 1 || (isMac() ? event.metaKey : event.ctrlKey);
    if (event.shiftKey) {
        return 'newTab' satisfies OpenGesture;
    }
    return (background ? 'backgroundTab' : 'auto') satisfies OpenGesture;
};

export const currentOpenGesture: () => OpenGesture = () => {
    return openIntentFromEvent(activeEvent);
};

export const opensPlaceAttribute = 'data-opens-place';

export const opensPlace = { [opensPlaceAttribute]: '' } as const;

export function trackOpenGestures(
    target: Pick<Window, 'addEventListener' | 'removeEventListener'>
) {
    const record = (event: Event) => {
        if (!event.isTrusted || (isKeyEvent(event) && event.key !== 'Enter')) {
            return;
        }
        activeEvent = event as MouseEvent | KeyboardEvent;
        const recorded = activeEvent;
        setTimeout(() => {
            if (activeEvent === recorded) {
                activeEvent = null;
            }
        }, 0);
    };
    for (const type of trackedTypes) {
        target.addEventListener(type, record, true);
    }
    return () => {
        for (const type of trackedTypes) {
            target.removeEventListener(type, record, true);
        }
        activeEvent = null;
    };
}

let activeEvent: OpenGestureEvent | null = null;

const trackedTypes = ['pointerup', 'mouseup', 'click', 'auxclick', 'keydown', 'keyup'] as const;

function isKeyEvent(event: Event): event is KeyboardEvent {
    return event.type === 'keydown' || event.type === 'keyup';
}

function isMac() {
    return typeof navigator !== 'undefined' && /Mac/u.test(navigator.platform);
}
