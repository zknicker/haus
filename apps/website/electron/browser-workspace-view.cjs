'use strict';

const { installBrowserShortcuts } = require('./browser-shortcuts.cjs');
const { installBrowserPageLinks } = require('./browser-page-links.cjs');
const { installBrowserPageMenu } = require('./browser-page-menu.cjs');
const { trackBrowserTabState } = require('./browser-tab-state.cjs');

function createBrowserView(
    host,
    url,
    { WebContentsView, browserSession, page, takesFocus = true, webContents }
) {
    const view = new WebContentsView(
        webContents
            ? { webContents }
            : {
                  webPreferences: {
                      session: browserSession,
                      focusOnNavigation: takesFocus,
                      nodeIntegration: false,
                      contextIsolation: true,
                      sandbox: true,
                      webSecurity: true,
                  },
              }
    );
    view.setVisible(false);
    const state = {
        url,
        title: new URL(url).hostname,
        faviconUrl: null,
        loading: true,
        error: null,
        canGoBack: false,
        canGoForward: false,
        zoomFactor: 1,
        find: null,
    };
    const contents = view.webContents;
    const entry = { view, state, load: () => undefined };
    const { openPopup, publish, requestOpen: openPage } = host;
    installBrowserShortcuts(contents, host.runShortcut);
    trackBrowserTabState(contents, state, {
        fallbackUrl: url,
        isLive: () => host.isLive(entry),
        publish,
    });
    installBrowserPageLinks(contents, {
        openExternal: page.openExternal,
        openPage,
        openPopup,
        onNavigate: () => {
            state.error = null;
        },
    });
    installBrowserPageMenu(contents, host.window, { ...page, openPage });
    contents.on('focus', host.onFocus);
    contents.once('destroyed', () => host.onClosed(entry));
    if (webContents) {
        return entry;
    }
    entry.load = () =>
        contents.loadURL(url).catch((error) => {
            if (host.isLive(entry) && error.code !== 'ERR_ABORTED') {
                state.error = error.message;
                state.loading = false;
                publish();
            }
        });
    return entry;
}

module.exports = { createBrowserView };
