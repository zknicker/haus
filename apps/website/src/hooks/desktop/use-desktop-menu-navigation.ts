import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

export function useDesktopMenuNavigation(menu: {
    openSearch: () => void;
    openSettings: () => void;
}) {
    useEffect(() => getDesktopBridge()?.onOpenSettings?.(menu.openSettings), [menu.openSettings]);

    useEffect(() => getDesktopBridge()?.onOpenSearch?.(menu.openSearch), [menu.openSearch]);
}

type HistoryDirection = 'back' | 'forward';

let paneHistory: ((direction: HistoryDirection) => void) | null = null;

export function useDesktopPaneHistory(handler: (direction: HistoryDirection) => void) {
    useEffect(() => {
        paneHistory = handler;
        return () => {
            if (paneHistory === handler) {
                paneHistory = null;
            }
        };
    }, [handler]);
}

export function useDesktopHistoryNavigation() {
    const navigate = useNavigate();

    useEffect(() => {
        const bridge = getDesktopBridge();
        if (!bridge) {
            return;
        }
        const follow = (direction: HistoryDirection) => {
            if (paneHistory) {
                paneHistory(direction);
                return;
            }
            navigate(direction === 'back' ? -1 : 1);
        };
        const onMouseUp = (event: MouseEvent) => {
            const direction = mouseHistoryDirection(event.button);
            if (direction) {
                event.preventDefault();
                follow(direction);
            }
        };
        window.addEventListener('mouseup', onMouseUp);
        const unsubscribe = bridge.onHistoryNavigate?.(follow);
        return () => {
            window.removeEventListener('mouseup', onMouseUp);
            unsubscribe?.();
        };
    }, [navigate]);
}

export function mouseHistoryDirection(button: number) {
    if (button === 3) {
        return 'back' satisfies HistoryDirection | null;
    }
    return (button === 4 ? 'forward' : null) satisfies HistoryDirection | null;
}
