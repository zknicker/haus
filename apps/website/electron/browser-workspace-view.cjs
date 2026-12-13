'use strict';

const { installBrowserShortcuts } = require('./browser-shortcuts.cjs');
const { installBrowserPageLinks } = require('./browser-page-links.cjs');
const { installBrowserPageMenu } = require('./browser-page-menu.cjs');
const { trackBrowserTabState } = require('./browser-tab-state.cjs');

function createBrowserView(host, url, { WebContentsView, browserSession, page, webContents }) {
    const view = new WebContentsView(
        webContents
            ? { webContents }
            : {
                  webPreferences: {
                      session: browserSession,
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
    const entry = { host, view, state, load: () => undefined };
    const publish = () => entry.host.publish();
    const openTab = (target, options) => entry.host.requestOpen(target, options);
    installBrowserShortcuts(contents, (action) => entry.host.runShortcut(action));
    trackBrowserTabState(contents, state, {
        fallbackUrl: url,
        isLive: () => entry.host.isLive(entry),
        publish,
    });
    installBrowserPageLinks(contents, {
        openExternal: page.openExternal,
        openPopup: (target, options) => entry.host.openPopup(target, options),
        openTab,
        onNavigate: () => {
            state.error = null;
        },
    });
    installBrowserPageMenu(contents, () => entry.host.window, { ...page, openTab });
    contents.on('focus', () => entry.host.onFocus());
    contents.once('destroyed', () => entry.host.onClosed(entry));
    if (webContents) {
        return entry;
    }
    entry.load = () =>
        contents.loadURL(url).catch((error) => {
            if (entry.host.isLive(entry) && error.code !== 'ERR_ABORTED') {
                state.error = error.message;
                state.loading = false;
                publish();
            }
        });
    return entry;
}

module.exports = { createBrowserView };
