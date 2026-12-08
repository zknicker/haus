import { useEffect } from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

export function useDesktopDockBadge(unreadTotal: number) {
    useEffect(() => {
        void getDesktopBridge()?.setDockBadge?.(unreadTotal);
    }, [unreadTotal]);

    useEffect(
        () => () => {
            void getDesktopBridge()?.setDockBadge?.(0);
        },
        []
    );
}
