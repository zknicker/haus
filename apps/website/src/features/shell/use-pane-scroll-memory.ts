import * as React from 'react';
import { useDesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { currentEntry } from '../../hooks/desktop-panes/page-history.ts';
import type { PaneSide } from '../../hooks/desktop-panes/panes-model.ts';

const saveDelayMs = 200;
const restoreFrames = 30;
const pageScrollerSelector = '[data-page-scroll]';

export function usePaneScrollMemory(
    frame: React.RefObject<HTMLElement | null>,
    { entryKey, pane }: { entryKey: string; pane: PaneSide }
) {
    const { savePageState, store } = useDesktopPaneCommands();

    React.useEffect(() => {
        const root = frame.current;
        if (!root) {
            return;
        }
        let pending: number | null = null;
        let saved: number | undefined;
        const flush = () => {
            pending = null;
            const history = store.latest()[pane];
            if (history && currentEntry(history).key === entryKey) {
                savePageState(pane, saved === undefined ? {} : { scrollTop: saved });
            }
        };
        const onScroll = (event: Event) => {
            if (
                !(event.target instanceof HTMLElement && event.target.matches(pageScrollerSelector))
            ) {
                return;
            }
            saved = event.target.scrollTop;
            if (pending !== null) {
                window.clearTimeout(pending);
            }
            pending = window.setTimeout(flush, saveDelayMs);
        };
        root.addEventListener('scroll', onScroll, { capture: true, passive: true });
        return () => {
            root.removeEventListener('scroll', onScroll, { capture: true });
            if (pending !== null) {
                window.clearTimeout(pending);
                flush();
            }
        };
    }, [entryKey, frame, pane, savePageState, store]);

    React.useLayoutEffect(() => {
        const root = frame.current;
        const history = store.latest()[pane];
        const entry = history ? currentEntry(history) : null;
        const scrollTop = entry?.key === entryKey ? entry.pageState.scrollTop : undefined;
        if (!root || scrollTop === undefined) {
            return;
        }
        return restoreOffset(root, scrollTop);
    }, [entryKey, frame, pane, store]);
}

function restoreOffset(root: HTMLElement, scrollTop: number) {
    let frames = 0;
    let handle = 0;
    const attempt = () => {
        const target = root.querySelector(pageScrollerSelector);
        if (target && target.scrollHeight - target.clientHeight >= scrollTop) {
            target.scrollTop = scrollTop;
            return;
        }
        frames += 1;
        if (frames < restoreFrames) {
            handle = window.requestAnimationFrame(attempt);
        }
    };
    attempt();
    return () => window.cancelAnimationFrame(handle);
}
