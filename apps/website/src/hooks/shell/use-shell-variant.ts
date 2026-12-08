import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

/**
 * The desktop window's one layout (docs/features/desktop-window-layout.md):
 * the window band over one rounded card. The web has no window band.
 */
export type ShellVariant = 'band';

/**
 * Mount once in the server shell: stamps `data-shell-variant` on the document
 * root for the theme layer, and returns it (null on the web).
 */
export function useShellVariantSync() {
    const variant: ShellVariant | null = desktopShell() ? 'band' : null;
    // Layout effect: the theme keys off this attribute, so it lands before the first paint.
    React.useLayoutEffect(() => {
        if (!variant) {
            return;
        }
        const root = document.documentElement;
        root.dataset.shellVariant = variant;
        return () => {
            delete root.dataset.shellVariant;
        };
    }, [variant]);
    return variant;
}

/** The desktop shell is the one that hosts workspace tabs, and so the window band. */
function desktopShell() {
    return Boolean(getDesktopBridge()?.browserCommand);
}
