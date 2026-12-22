import * as React from 'react';
import type { Selection } from 'react-aria-components';
import { lastLibraryItem } from './library-focus.ts';
import type { LibrarySelection } from './library-selection.ts';

const focusFrames = 60;

interface Picked {
    focus: string | null;
    folder: string;
    keys: Selection;
}

export function useLibrarySelection(
    folder: string,
    root: React.RefObject<HTMLElement | null>,
    items: unknown
) {
    const [picked, setPicked] = React.useState<Picked>(() => handoff(folder));
    const opened = React.useMemo(() => handoff(folder), [folder]);
    const current: Picked = picked.folder === folder ? picked : opened;

    React.useEffect(() => {
        if (!(current.focus && items)) {
            return;
        }
        const selector = `[data-key="${CSS.escape(current.focus)}"]`;
        const settle = () =>
            setPicked((state) =>
                state.folder === current.folder
                    ? { ...state, focus: null }
                    : { folder: current.folder, focus: null, keys: current.keys }
            );
        let frame = 0;
        let tries = 0;
        let placed = false;
        const hold = () => {
            const active = document.activeElement;
            const element = root.current?.querySelector(selector);
            if (placed && active !== element && active !== document.body && active !== null) {
                settle();
                return;
            }
            if (element instanceof HTMLElement && active !== element) {
                element.focus({ preventScroll: placed });
                if (!placed && document.activeElement === element) {
                    placed = true;
                    element.scrollIntoView({ block: 'nearest' });
                }
            }
            tries += 1;
            if (tries < focusFrames) {
                frame = requestAnimationFrame(hold);
            } else {
                settle();
            }
        };
        hold();
        return () => cancelAnimationFrame(frame);
    }, [current.focus, current.folder, current.keys, items, root]);

    const follow = (from: string, to: string) => {
        const focused = document.activeElement?.closest('[data-key]')?.getAttribute('data-key');
        setPicked((state) =>
            state.folder === folder && state.keys !== 'all' && state.keys.has(from)
                ? {
                      folder,
                      focus: focused === from ? to : state.focus,
                      keys: new Set([...state.keys].map((key) => (key === from ? to : key))),
                  }
                : state
        );
    };

    return {
        clear: () => setPicked({ folder, focus: null, keys: new Set() }),
        follow,
        keys: current.keys,
        onChange: (keys) => setPicked({ folder, focus: null, keys }),
        pick: (next, key) => setPicked({ folder: next, focus: key, keys: new Set([key]) }),
    } satisfies LibrarySelection & {
        follow: (from: string, to: string) => void;
        pick: (folder: string, key: string) => void;
    };
}

function handoff(folder: string) {
    const key = lastLibraryItem(folder);
    return { folder, focus: key, keys: new Set(key ? [key] : []) } satisfies Picked;
}
