import type { LiveAction, LiveSize } from '@haus/api';
import * as React from 'react';

const settleMs = 150;

export function liveSizeOf(element: Pick<HTMLElement, 'clientHeight' | 'clientWidth'>) {
    return {
        height: within(element.clientHeight),
        scale: Math.min(2, Math.max(1, window.devicePixelRatio)),
        width: within(element.clientWidth),
    } satisfies LiveSize;
}

export function useLiveResize(
    canvas: React.RefObject<HTMLCanvasElement | null>,
    send: (action: LiveAction) => void
) {
    React.useEffect(() => {
        const element = canvas.current;
        if (!element) {
            return;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        let sent = JSON.stringify(liveSizeOf(element));
        const observer = new ResizeObserver(() => {
            clearTimeout(timer);
            timer = setTimeout(() => {
                const size = liveSizeOf(element);
                const next = JSON.stringify(size);
                if (next !== sent) {
                    sent = next;
                    send({ kind: 'resize', ...size });
                }
            }, settleMs);
        });
        observer.observe(element);
        return () => {
            clearTimeout(timer);
            observer.disconnect();
        };
    }, [canvas, send]);
}

function within(pixels: number) {
    return Math.min(4096, Math.max(200, Math.round(pixels)));
}
