import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

export function useCloseWhenAppLeaves(isOpen: boolean, close: () => void) {
    const leave = React.useEffectEvent(close);

    React.useEffect(() => {
        if (!isOpen) {
            return;
        }
        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                leave();
            }
        };
        const handleBlur = () => leave();
        document.addEventListener('visibilitychange', handleVisibilityChange);
        const bridge = getDesktopBridge();
        const stopNative = bridge?.onWindowFocusChanged?.((focused) => {
            if (!focused) {
                leave();
            }
        });
        if (!stopNative) {
            window.addEventListener('blur', handleBlur);
        }

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('blur', handleBlur);
            stopNative?.();
        };
    }, [isOpen]);
}
