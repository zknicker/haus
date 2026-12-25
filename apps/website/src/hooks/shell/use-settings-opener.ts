import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { serverSettingsRoute } from '../../features/servers/server-routes.ts';
import {
    type DesktopPaneCommands,
    useOptionalDesktopPanes,
} from '../desktop-panes/desktop-panes-context.ts';
import { currentOpenGesture, type OpenGesture } from '../desktop-panes/open-gesture.ts';
import { openWithGesture } from '../desktop-panes/pane-navigation.ts';

export function useSettingsOpener(slug: string, navigate: (path: string) => void) {
    const panes = useOptionalDesktopPanes();
    const latest = React.useRef({ navigate, panes, slug });
    latest.current = { navigate, panes, slug };
    return React.useCallback(() => {
        const current = latest.current;
        const path = serverSettingsRoute(current.slug);
        if (current.panes) {
            openSettingsPage(current.panes, path, currentOpenGesture());
        } else {
            current.navigate(path);
        }
    }, []);
}

export function useSettingsPageOpener() {
    const navigate = useNavigate();
    const panes = useOptionalDesktopPanes();
    return (path: string) =>
        panes ? openSettingsPage(panes, path, currentOpenGesture()) : navigate(path);
}

export function openSettingsPage(
    panes: Pick<DesktopPaneCommands, 'open' | 'openInNewWindow' | 'openOnRight' | 'openSettings'>,
    path: string,
    gesture: OpenGesture
) {
    const location = { kind: 'app', path } as const;
    if (gesture === 'auto') {
        panes.openSettings(location);
    } else {
        openWithGesture(panes, null, location, gesture);
    }
}
