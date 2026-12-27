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
    send: (action: LiveAction) => void,
    mode: 'dev-server' | 'control' | null = 'dev-server'
) {
    React.useEffect(() => {
        const element = canvas.current;
        if (!element || !mode) {
            return;
        }
        let timer: ReturnType<typeof setTimeout> | undefined;
        const initial = liveSizeOf(element);
        if (mode === 'control') {
            send({ kind: 'resize', ...initial });
        }
        let sent = JSON.stringify(initial);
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
    }, [canvas, send, mode]);
}

function within(pixels: number) {
    return Math.min(4096, Math.max(200, Math.round(pixels)));
}
