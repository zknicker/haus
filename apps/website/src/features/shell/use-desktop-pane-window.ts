import * as React from 'react';
import type { Location } from 'react-router-dom';
import {
    useDesktopPaneCommands,
    useDesktopPanesSelector,
} from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { trackOpenGestures } from '../../hooks/desktop-panes/open-gesture.ts';
import { type DesktopPanesState, paneLocation } from '../../hooks/desktop-panes/panes-model.ts';
import { serverRoute } from '../servers/server-routes.ts';
import {
    elsewhereLink,
    inServerPath,
    openElsewhereLink,
    preventsMiddlePress,
    relayPlaceClick,
} from './desktop-open-clicks.ts';

export function useDesktopPaneWindow(windowLocation: Location, slug: string) {
    const panes = useDesktopPaneCommands();
    const serverPath = serverRoute(slug);
    const mirrorPath = useDesktopPanesSelector(primaryPath);
    React.useEffect(() => {
        if (mirrorPath && window.location.hash !== `#${mirrorPath}`) {
            window.history.replaceState(window.history.state, '', `#${mirrorPath}`);
        }
    }, [mirrorPath]);

    const windowPath = `${windowLocation.pathname}${windowLocation.search}`;
    const seenWindowPath = React.useRef(windowPath);
    React.useEffect(() => {
        if (seenWindowPath.current === windowPath) {
            return;
        }
        seenWindowPath.current = windowPath;
        if (!inServerPath(windowPath, serverPath)) {
            return;
        }
        if (import.meta.env.DEV) {
            console.warn(
                `[haus] the window router navigated to ${windowPath}; desktop pages route through their pane.`
            );
        }
        panes.open(null, { kind: 'app', path: windowPath });
    }, [panes, serverPath, windowPath]);

    React.useEffect(() => trackOpenGestures(window), []);

    React.useEffect(() => {
        const press = (event: MouseEvent) => {
            if (preventsMiddlePress(event)) {
                event.preventDefault();
            }
        };
        const open = (event: MouseEvent) => {
            if (relayPlaceClick(event)) {
                return;
            }
            const link = elsewhereLink(event, serverPath);
            if (!link) {
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            openElsewhereLink(panes, link);
        };
        document.addEventListener('mousedown', press, true);
        document.addEventListener('click', open, true);
        document.addEventListener('auxclick', open, true);
        return () => {
            document.removeEventListener('mousedown', press, true);
            document.removeEventListener('click', open, true);
            document.removeEventListener('auxclick', open, true);
        };
    }, [panes, serverPath]);
}

function primaryPath(state: DesktopPanesState) {
    const location = paneLocation(state, 'primary');
    return location?.kind === 'app' ? location.path : null;
}
