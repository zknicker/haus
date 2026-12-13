import * as React from 'react';

export function usePaneRects(stage: React.RefObject<HTMLElement | null>, split: boolean) {
    React.useLayoutEffect(() => {
        const root = stage.current;
        if (!root) {
            return;
        }
        const panes = [...root.querySelectorAll<HTMLElement>('.desktop-pane[data-pane]')];
        const write = () => {
            const origin = root.getBoundingClientRect();
            for (const pane of panes) {
                const side = pane.dataset.pane;
                const rect = pane.getBoundingClientRect();
                root.style.setProperty(`--desktop-pane-${side}-x`, `${rect.left - origin.left}px`);
                root.style.setProperty(`--desktop-pane-${side}-y`, `${rect.top - origin.top}px`);
                root.style.setProperty(`--desktop-pane-${side}-w`, `${rect.width}px`);
                root.style.setProperty(`--desktop-pane-${side}-h`, `${rect.height}px`);
            }
        };
        write();
        const observer = new ResizeObserver(write);
        observer.observe(root);
        for (const pane of panes) {
            observer.observe(pane);
        }
        return () => observer.disconnect();
        // oxlint-disable-next-line react/exhaustive-effect-dependencies -- `split` adds or removes a pane element to observe.
    }, [stage, split]);
}
