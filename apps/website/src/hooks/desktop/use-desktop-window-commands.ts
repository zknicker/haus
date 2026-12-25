import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

let closeFocusedPane: (() => boolean) | null = null;

export function useClosePaneRequest(closePane: () => boolean) {
    React.useEffect(() => {
        closeFocusedPane = closePane;
        return () => {
            if (closeFocusedPane === closePane) {
                closeFocusedPane = null;
            }
        };
    }, [closePane]);
}

export function useDesktopWindowCommands() {
    React.useEffect(() => {
        const bridge = getDesktopBridge();
        return bridge?.onCloseWindowRequest?.(() => {
            if (!closeFocusedPane?.()) {
                void bridge.closeWindow();
            }
        });
    }, []);
}
