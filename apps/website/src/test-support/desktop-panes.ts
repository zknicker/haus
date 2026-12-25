import {
    type DesktopPanesState,
    initialPanes,
    type PageHistory,
    type PageLocation,
} from '../hooks/desktop-panes/panes-model.ts';
import { createDesktopPanesStore } from '../hooks/desktop-panes/panes-store.ts';
import { createDesktopPaneCommands } from '../hooks/desktop-panes/use-desktop-panes-controller.ts';

export const serverPath = '/s/acme';

export function app(page: string) {
    return { kind: 'app', path: `${serverPath}/${page}` } satisfies PageLocation;
}

export function web(viewId: string) {
    return {
        kind: 'browser',
        title: viewId,
        url: `https://${viewId}.example/`,
        viewId,
    } satisfies PageLocation;
}

export function paneWindow(first: PageLocation = app('inbox')) {
    const newWindows: string[] = [];
    const store = createDesktopPanesStore(initialPanes(first, 'first'));
    const panes = createDesktopPaneCommands(store, {
        home: app(''),
        openWindow: (path) => newWindows.push(path),
        serverId: 'srv_acme',
    });
    return { newWindows, panes, shown: () => describePanes(store.latest()) };
}

export function describePanes({ focusedPane, primary, secondary }: DesktopPanesState) {
    return {
        focused: focusedPane,
        primary: trail(primary),
        secondary: secondary ? trail(secondary) : null,
    };
}

function trail(history: PageHistory) {
    return history.entries
        .map(({ location }, index) => {
            const name =
                location.kind === 'app'
                    ? location.path.slice(serverPath.length + 1)
                    : `web:${location.viewId}`;
            return index === history.index ? `[${name}]` : name;
        })
        .join(' ');
}
