import * as React from 'react';
import type { DesktopPanesState } from '../desktop-panes/panes-model.ts';
import { focusedViewId } from './browser-view-panes.ts';
import { useHeldBrowserViews } from './held-browser-views.ts';

export function useFocusedBrowserView(state: DesktopPanesState) {
    const held = useHeldBrowserViews();
    const [heldFocus, setHeldFocus] = React.useState<string | null>(null);
    React.useEffect(() => {
        const follow = ({ target }: Event) => {
            const page = target instanceof Element ? target.closest('[data-browser-page]') : null;
            setHeldFocus(page?.getAttribute('data-browser-page') ?? null);
        };
        document.addEventListener('focusin', follow);
        document.addEventListener('pointerdown', follow);
        return () => {
            document.removeEventListener('focusin', follow);
            document.removeEventListener('pointerdown', follow);
        };
    }, []);
    return {
        focusedId: heldFocus && held.has(heldFocus) ? heldFocus : focusedViewId(state),
        held,
        setHeldFocus,
    };
}
