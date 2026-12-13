import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

export type ShellVariant = 'band';

export function useShellVariantSync() {
    const variant: ShellVariant | null = desktopShell() ? 'band' : null;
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

function desktopShell() {
    return Boolean(getDesktopBridge()?.browserCommand);
}
