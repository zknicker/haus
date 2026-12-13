import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import type { BrowserBounds, BrowserViewPlacement } from '../../lib/desktop-browser.ts';

export function createBrowserViewLayout(
    send: (placements: readonly BrowserViewPlacement[]) => Promise<void>
) {
    const bounds = new Map<string, BrowserBounds>();
    let focusedViewId: string | null = null;
    const flush = () =>
        send(
            [...bounds].map(([viewId, value]) => ({
                bounds: value,
                focused: viewId === focusedViewId,
                viewId,
            }))
        );
    const focus = (viewId: string | null) => {
        if (focusedViewId === viewId) {
            return Promise.resolve();
        }
        const affected = [focusedViewId, viewId].some((id) => id !== null && bounds.has(id));
        focusedViewId = viewId;
        return (affected ? flush() : Promise.resolve()) satisfies Promise<void>;
    };
    return {
        place(viewId: string, value: BrowserBounds | null) {
            if (value) {
                bounds.set(viewId, value);
            } else if (!bounds.delete(viewId)) {
                return Promise.resolve();
            }
            return flush();
        },
        focus,
        blur: (viewId: string) =>
            (focusedViewId === viewId ? focus(null) : Promise.resolve()) satisfies Promise<void>,
    };
}

export type BrowserViewLayout = ReturnType<typeof createBrowserViewLayout>;

export const browserViewLayout = createBrowserViewLayout(
    async (placements) => await getDesktopBridge()?.browserLayout?.(placements)
);
