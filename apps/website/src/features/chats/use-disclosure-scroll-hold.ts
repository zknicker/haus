import * as React from 'react';

const scrollEndTolerance = 8;
const toggleKeys = new Set(['Enter', ' ']);
const scrollKeys = new Set(['ArrowDown', 'ArrowUp', 'End', 'Home', 'PageDown', 'PageUp', ' ']);

export function useDisclosureScrollHold({
    contentRef,
    enabled,
    viewportRef,
}: {
    contentRef: React.RefObject<HTMLDivElement | null>;
    enabled: boolean;
    viewportRef: React.RefObject<HTMLDivElement | null>;
}) {
    const [holding, setHolding] = React.useState(false);

    React.useEffect(() => {
        const viewport = viewportRef.current;
        if (!(enabled && viewport)) {
            return;
        }
        let hold: {
            content: HTMLElement;
            observer: ResizeObserver;
            pad: number;
            top: number;
            scrolled: boolean;
        } | null = null;

        const release = () => {
            if (!hold) {
                return;
            }
            hold.observer.disconnect();
            hold.content.style.paddingBottom = '';
            hold = null;
            setHolding(false);
        };
        const settle = () => {
            if (!hold) {
                return;
            }
            const natural = viewport.scrollHeight - hold.pad;
            const pad = Math.max(0, Math.floor(hold.top + viewport.clientHeight - natural));
            if (pad !== hold.pad) {
                hold.pad = pad;
                hold.content.style.paddingBottom = pad > 0 ? `${pad}px` : '';
            }
            if (viewport.scrollTop !== hold.top) {
                viewport.scrollTop = hold.top;
            }
        };
        const start = (target: EventTarget | null) => {
            const content = contentRef.current;
            if (
                !(
                    content &&
                    target instanceof Element &&
                    target.closest('[aria-expanded]:not([aria-haspopup])')
                )
            ) {
                return false;
            }
            if (hold) {
                hold.top = viewport.scrollTop;
                return true;
            }
            const observer = new ResizeObserver(settle);
            hold = { content, observer, pad: 0, scrolled: false, top: viewport.scrollTop };
            observer.observe(content);
            setHolding(true);
            return true;
        };
        const onPointerUp = (event: PointerEvent) => {
            start(event.target);
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (toggleKeys.has(event.key) && start(event.target)) {
                return;
            }
            if (hold && scrollKeys.has(event.key)) {
                hold.scrolled = true;
            }
        };
        const onIntent = () => {
            if (hold) {
                hold.scrolled = true;
            }
        };
        const onScroll = () => {
            if (!hold) {
                return;
            }
            hold.top = viewport.scrollTop;
            settle();
            const atEnd =
                viewport.scrollHeight - viewport.clientHeight - viewport.scrollTop <=
                scrollEndTolerance;
            if (hold.pad === 0 && (hold.scrolled || atEnd)) {
                release();
            }
        };

        viewport.addEventListener('pointerup', onPointerUp, { capture: true });
        viewport.addEventListener('keydown', onKeyDown, { capture: true });
        viewport.addEventListener('wheel', onIntent, { passive: true });
        viewport.addEventListener('touchmove', onIntent, { passive: true });
        viewport.addEventListener('scroll', onScroll, { passive: true });
        return () => {
            viewport.removeEventListener('pointerup', onPointerUp, { capture: true });
            viewport.removeEventListener('keydown', onKeyDown, { capture: true });
            viewport.removeEventListener('wheel', onIntent);
            viewport.removeEventListener('touchmove', onIntent);
            viewport.removeEventListener('scroll', onScroll);
            release();
        };
    }, [contentRef, enabled, viewportRef]);

    return holding;
}
