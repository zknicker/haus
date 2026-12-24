import * as React from 'react';
import type { BrowserCommand } from '../../lib/desktop-browser.ts';

export interface BrowserFind {
    close: () => void;
    focusRequest: number;
    open: (viewId: string) => void;
    setText: (text: string) => void;
    step: (forward: boolean, viewId?: string) => void;
    tabId: string | null;
    text: string;
}

export function useBrowserFind(activeId: string | null, command: (input: BrowserCommand) => void) {
    const [state, setState] = React.useState({ tabId: null as string | null, text: '' });
    const [focusRequest, setFocusRequest] = React.useState(0);
    const latest = React.useRef(state);
    latest.current = state;

    const search = React.useCallback(
        (id: string, text: string, forward: boolean, newSession: boolean) => {
            if (text) {
                command({ kind: 'find', id, text, forward, newSession });
            } else {
                command({ kind: 'stop-find', id });
            }
        },
        [command]
    );
    const open = React.useCallback(
        (viewId: string) => {
            const { tabId, text } = latest.current;
            setFocusRequest((value) => value + 1);
            if (tabId === viewId) {
                return;
            }
            setState({ tabId: viewId, text });
            if (text) {
                search(viewId, text, true, true);
            }
        },
        [search]
    );
    const close = React.useCallback(() => {
        const { tabId } = latest.current;
        if (tabId) {
            command({ kind: 'stop-find', id: tabId });
            setState((value) => ({ ...value, tabId: null }));
        }
    }, [command]);
    const setText = React.useCallback(
        (text: string) => {
            const { tabId } = latest.current;
            setState((value) => ({ ...value, text }));
            if (tabId) {
                search(tabId, text, true, true);
            }
        },
        [search]
    );
    const step = React.useCallback(
        (forward: boolean, viewId?: string) => {
            const { tabId, text } = latest.current;
            if (!tabId && viewId) {
                open(viewId);
            } else if (tabId && text) {
                search(tabId, text, forward, false);
            }
        },
        [open, search]
    );

    React.useEffect(() => {
        const { tabId } = latest.current;
        if (tabId && tabId !== activeId) {
            command({ kind: 'stop-find', id: tabId });
            setState((value) => ({ ...value, tabId: null }));
        }
    }, [activeId, command]);

    return React.useMemo(
        () => ({ close, focusRequest, open, setText, step, tabId: state.tabId, text: state.text }),
        [close, focusRequest, open, setText, step, state.tabId, state.text]
    );
}
