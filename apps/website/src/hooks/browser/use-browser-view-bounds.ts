import { toast } from '@heroui/react';
import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import {
    type BrowserBounds,
    type BrowserCapture,
    browserViewsCovered,
    subscribeBrowserViewCovers,
} from '../../lib/desktop-browser.ts';
import { createBrowserCover } from './browser-cover.ts';
import { browserViewLayout } from './browser-view-layout.ts';

export interface BrowserPageSnapshot {
    height: number;
    src: BrowserCapture;
    width: number;
}

const overlaySelector =
    '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="tooltip"]';

export function useBrowserViewBounds(
    host: React.RefObject<HTMLDivElement | null>,
    viewId: string,
    hidden: boolean
): BrowserPageSnapshot | null {
    const [snapshot, setSnapshot] = React.useState<BrowserPageSnapshot | null>(null);
    React.useLayoutEffect(() => {
        const element = host.current;
        const bridge = getDesktopBridge();
        if (!(element && bridge?.browserLayout)) {
            return;
        }
        const capture = bridge.browserCapture;
        const setBounds = (bounds: BrowserBounds | null) => browserViewLayout.place(viewId, bounds);
        let paintRequest = 0;
        const cover = createBrowserCover({
            afterFrame: nextFrame,
            capture: () => (capture ? capture(viewId) : Promise.resolve(null)),
            paint: async (src) => {
                paintRequest += 1;
                const request = paintRequest;
                if (!src) {
                    setSnapshot(null);
                    return;
                }
                const { width, height } = element.getBoundingClientRect();
                await decodeImage(src);
                if (request !== paintRequest) {
                    return;
                }
                setSnapshot({ src, width, height });
                await nextFrame();
                await nextFrame();
            },
            place: setBounds,
        });
        let frame = 0;
        let reportedFailure = false;
        const report = (error: Error) => {
            if (!reportedFailure) {
                reportedFailure = true;
                toast.danger('Browser view unavailable', { description: error.message });
            }
        };
        const resize = () => {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const rect = element.getBoundingClientRect();
                const overlay =
                    browserViewsCovered() ||
                    [...document.querySelectorAll(overlaySelector)].some((node) =>
                        overlaps(node, rect)
                    );
                const request = cover.update({
                    bounds: pageBounds(element, rect),
                    hidden,
                    overlay,
                });
                void request?.catch(report);
            });
        };
        const observer = new ResizeObserver(resize);
        const overlays = new MutationObserver((mutations) => {
            if (mutations.some(affectsOverlay)) {
                resize();
            }
        });
        const shellVariant = new MutationObserver(resize);
        const unsubscribeCovers = subscribeBrowserViewCovers(resize);
        observer.observe(element);
        overlays.observe(document.body, { childList: true, subtree: true });
        shellVariant.observe(document.documentElement, {
            attributeFilter: ['data-shell-variant'],
        });
        window.addEventListener('resize', resize);
        resize();
        return () => {
            cancelAnimationFrame(frame);
            cover.dispose();
            observer.disconnect();
            overlays.disconnect();
            shellVariant.disconnect();
            unsubscribeCovers();
            window.removeEventListener('resize', resize);
            void setBounds(null).catch(report);
        };
    }, [host, viewId, hidden]);
    return snapshot;
}

export function pageBounds(
    element: HTMLElement,
    rect: Pick<DOMRect, 'height' | 'width' | 'x' | 'y'>
): BrowserBounds {
    const radius = shellCardRadius(element);
    const bounds = { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
    return radius > 0 ? { ...bounds, radius } : bounds;
}

function shellCardRadius(element: HTMLElement) {
    for (const card of [element.closest('.app-shell-main'), element.closest('[data-app-layout]')]) {
        if (!card) {
            continue;
        }
        const style = getComputedStyle(card);
        const radius =
            Number.parseFloat(style.borderEndEndRadius) -
            Number.parseFloat(style.borderInlineEndWidth);
        if (Number.isFinite(radius) && radius > 0) {
            return radius;
        }
    }
    return 0;
}

function overlaps(node: Element, rect: DOMRect) {
    const overlayRect = node.getBoundingClientRect();
    return (
        node.getClientRects().length > 0 &&
        overlayRect.bottom > rect.top &&
        overlayRect.top < rect.bottom &&
        overlayRect.right > rect.left &&
        overlayRect.left < rect.right
    );
}

function nextFrame() {
    return new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
}

async function decodeImage(src: string) {
    const image = new Image();
    image.src = src;
    await image.decode().catch(() => undefined);
}

function affectsOverlay(mutation: MutationRecord) {
    if (mutation.target instanceof Element && mutation.target.closest(overlaySelector)) {
        return true;
    }
    return [...mutation.addedNodes, ...mutation.removedNodes].some(
        (node) =>
            node instanceof Element &&
            (node.matches(overlaySelector) || node.querySelector(overlaySelector) !== null)
    );
}
