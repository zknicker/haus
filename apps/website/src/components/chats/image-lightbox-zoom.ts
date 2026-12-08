import * as React from 'react';

const zoomStops = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4] as const;
const maxZoom = 4;

export interface ImageSize {
    height: number;
    width: number;
}

export function fitScale(image: ImageSize | null, stage: ImageSize | null): number {
    if (!(image && stage) || image.width <= 0 || image.height <= 0) {
        return 1;
    }
    return Math.min(1, stage.width / image.width, stage.height / image.height);
}

export function zoomInFrom(scale: number): number | null {
    return zoomStops.find((stop) => stop > scale + 1e-6) ?? null;
}

export function zoomOutFrom(scale: number, fit: number): number | null {
    const stop = [...zoomStops].reverse().find((entry) => entry < scale - 1e-6);
    return stop === undefined || stop <= fit + 1e-6 ? null : stop;
}

export function useLightboxZoom(image: ImageSize | null, resetKey: unknown) {
    const [zoom, setZoom] = React.useState<number | 'fit'>('fit');
    const [stage, setStage] = React.useState<ImageSize | null>(null);
    const observer = React.useRef<ResizeObserver | null>(null);
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- resetKey names the image shown.
    React.useEffect(() => setZoom('fit'), [resetKey]);
    const stageRef = React.useCallback((element: HTMLElement | null) => {
        observer.current?.disconnect();
        if (!element) {
            return;
        }
        observer.current = new ResizeObserver(([entry]) => {
            if (entry) {
                setStage({ height: entry.contentRect.height, width: entry.contentRect.width });
            }
        });
        observer.current.observe(element);
    }, []);
    const fit = fitScale(image, stage);
    const scale = zoom === 'fit' ? fit : zoom;
    const zoomIn = zoomInFrom(scale);
    const zoomOut = zoom === 'fit' ? null : (zoomOutFrom(scale, fit) ?? 'fit');
    return {
        canZoomIn: zoomIn !== null && scale < maxZoom,
        canZoomOut: zoomOut !== null,
        isFit: zoom === 'fit',
        label: `${Math.round(scale * 100)}%`,
        scale,
        stageRef,
        zoomIn: () => zoomIn !== null && setZoom(zoomIn),
        zoomOut: () => zoomOut !== null && setZoom(zoomOut),
    };
}
