import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { useClosePaneRequest } from '../desktop/use-desktop-window-commands.ts';
import { useDesktopPaneCommands } from './desktop-panes-context.ts';
import { paneLocation } from './panes-model.ts';

export function usePaneShortcuts() {
    const { close, store } = useDesktopPaneCommands();
    const queryClient = useQueryClient();
    const closeFocusedPane = React.useCallback(() => {
        const { focusedPane, secondary } = store.latest();
        if (!secondary) {
            return false;
        }
        close(focusedPane);
        return true;
    }, [close, store]);
    useClosePaneRequest(closeFocusedPane);

    React.useEffect(
        () =>
            getDesktopBridge()?.onBrowserShortcut?.((value) => {
                const state = store.latest();
                if (value === 'reload' && paneLocation(state, state.focusedPane)?.kind === 'app') {
                    void queryClient.invalidateQueries();
                }
            }),
        [queryClient, store]
    );
}
