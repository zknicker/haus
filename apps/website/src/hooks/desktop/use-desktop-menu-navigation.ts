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

let tabHistory: ((direction: HistoryDirection) => void) | null = null;

export function useDesktopTabHistory(handler: (direction: HistoryDirection) => void) {
    useEffect(() => {
        tabHistory = handler;
        return () => {
            if (tabHistory === handler) {
                tabHistory = null;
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
            if (tabHistory) {
                tabHistory(direction);
                return;
            }
            navigate(direction === 'back' ? -1 : 1);
        };
        // WARNING: Electron never turns mouse buttons 4 and 5 into navigation and macOS sends no app-command, so the renderer handles them.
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

export function mouseHistoryDirection(button: number): HistoryDirection | null {
    if (button === 3) {
        return 'back';
    }
    return button === 4 ? 'forward' : null;
}
