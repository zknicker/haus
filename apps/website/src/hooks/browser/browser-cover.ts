import {
    type BrowserBounds,
    type BrowserCapture,
    parseBrowserCapture,
} from '../../lib/desktop-browser.ts';

export interface BrowserCoverIO {
    afterFrame: () => Promise<void>;
    capture: () => Promise<unknown>;
    paint: (image: BrowserCapture | null) => Promise<void>;
    place: (bounds: BrowserBounds | null) => Promise<void>;
}

export interface BrowserLayoutReport {
    bounds: BrowserBounds;
    hidden: boolean;
    overlay: boolean;
}

export function createBrowserCover(io: BrowserCoverIO) {
    let generation = 0;
    let placement = '';
    const isCurrent = (request: number) => request === generation;
    const cover = {
        async cover(options: { snapshot: boolean }) {
            generation += 1;
            const request = generation;
            const image = options.snapshot
                ? parseBrowserCapture(await io.capture().catch(() => null))
                : null;
            if (!isCurrent(request)) {
                return;
            }
            await io.paint(image);
            if (isCurrent(request)) {
                await io.place(null);
            }
        },
        async reveal(bounds: BrowserBounds) {
            generation += 1;
            const request = generation;
            await io.place(bounds);
            if (!isCurrent(request)) {
                return;
            }
            await io.afterFrame();
            if (isCurrent(request)) {
                await io.paint(null);
            }
        },
        update(report: BrowserLayoutReport) {
            const next = report.hidden
                ? 'hidden'
                : report.overlay
                  ? 'overlay'
                  : JSON.stringify(report.bounds);
            if (next === placement) {
                return null;
            }
            placement = next;
            return (
                report.hidden || report.overlay
                    ? cover.cover({ snapshot: !report.hidden })
                    : cover.reveal(report.bounds)
            ) satisfies Promise<void> | null;
        },
        dispose() {
            generation += 1;
        },
    };
    return cover;
}
