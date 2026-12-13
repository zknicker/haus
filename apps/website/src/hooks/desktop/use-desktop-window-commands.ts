import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';

export interface DesktopTabPaneCommands {
    closeActiveTab: () => boolean;
    openNewTab: () => boolean;
}

let activePaneCommands: DesktopTabPaneCommands | null = null;

export function registerDesktopTabPane(commands: DesktopTabPaneCommands) {
    activePaneCommands = commands;
    return (() => {
        if (activePaneCommands === commands) {
            activePaneCommands = null;
        }
    }) satisfies () => void;
}

export function handleCloseWindowRequest(closeWindow: () => void) {
    if (!activePaneCommands?.closeActiveTab()) {
        closeWindow();
    }
}

export function handleNewTabRequest() {
    activePaneCommands?.openNewTab();
}

export function useDesktopWindowCommands() {
    React.useEffect(() => {
        const bridge = getDesktopBridge();
        if (!bridge) {
            return;
        }

        const unsubscribeClose = bridge.onCloseWindowRequest?.(() => {
            handleCloseWindowRequest(() => {
                void bridge.closeWindow();
            });
        });
        const unsubscribeNewTab = bridge.onNewTabRequest?.(() => {
            handleNewTabRequest();
        });

        return () => {
            unsubscribeClose?.();
            unsubscribeNewTab?.();
        };
    }, []);
}

export function useDesktopTabPane(commands: DesktopTabPaneCommands & { active: boolean }) {
    const latest = React.useRef(commands);
    React.useEffect(() => {
        latest.current = commands;
    });

    React.useEffect(() => {
        if (!commands.active) {
            return;
        }

        return registerDesktopTabPane({
            closeActiveTab: () => latest.current.closeActiveTab(),
            openNewTab: () => latest.current.openNewTab(),
        });
    }, [commands.active]);
}
