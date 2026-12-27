'use strict';

const { randomUUID } = require('node:crypto');
const { captureBrowserPage } = require('./browser-capture.cjs');
const { browserUrl } = require('./browser-url.cjs');
const { findInPage, runPageAction, stopFindInPage } = require('./browser-page-actions.cjs');
const { runBrowserWindowAction } = require('./browser-window-actions.cjs');
const {
    applyBrowserPlacements,
    assertViewId,
    parseBrowserPlacements,
} = require('./browser-workspace-layout.cjs');
const { createBrowserView } = require('./browser-workspace-view.cjs');
const { waitForSkoolSession } = require('./skool-login.cjs');

const { connectAgentBrowser } = require('./agent-browser.cjs');
const maxViews = 20;

function createBrowserWorkspace(
    window,
    { WebContentsView, browserSession, page, skoolSession, agentSession }
) {
    const shared = new Map();
    const views = new Map();
    let placements = [];
    let mounted = false;
    const snapshot = () => ({
        tabs: [...views].map(([id, entry]) => ({ id, ...entry.state })),
    });
    const send = (channel, value) => {
        if (!window.webContents.isDestroyed()) {
            window.webContents.send(channel, value);
        }
    };
    const publish = () => send('desktop:browser:state', snapshot());
    const layout = () => applyBrowserPlacements(window, views, placements);
    const isPlaced = (id) => placements.some((placement) => placement.viewId === id);
    const focusedId = () => placements.find((placement) => placement.focused)?.viewId ?? null;
    const requestOpen = (url, openerId, { background = false } = {}, viewId = null) =>
        send('desktop:browser:open-request', {
            url: browserUrl(url),
            openerId,
            background,
            viewId,
        });
    const add = (viewId, url, options) => {
        const entry = createBrowserView(hostFor(viewId), url, {
            WebContentsView,
            browserSession,
            page,
            ...options,
        });
        views.set(viewId, entry);
        window.contentView.addChildView(entry.view);
        layout();
        publish();
        return entry;
    };
    const openPopup = (openerId, url, options) => {
        if (!mounted || views.size >= maxViews) {
            return null;
        }
        return ({ webContents }) => {
            const viewId = randomUUID();
            const entry = add(viewId, url, { webContents });
            requestOpen(url, openerId, options, viewId);
            return entry.view.webContents;
        };
    };
    const closed = (viewId, entry) => {
        if (views.get(viewId) === entry) {
            detach(viewId);
            send('desktop:browser:closed', viewId);
        }
    };
    const hostFor = (viewId) => ({
        window,
        isLive: (entry) => views.get(viewId) === entry,
        publish,
        requestOpen: (target, options) => requestOpen(target, viewId, options),
        openPopup: (target, options) => openPopup(viewId, target, options),
        onClosed: (entry) => closed(viewId, entry),
        runShortcut: (action) => runBrowserWindowAction(window, scopedTo(viewId), action),
        onFocus: () => send('desktop:browser:focus', viewId),
    });
    const open = (url, viewId, options = {}) => {
        if (views.has(viewId)) {
            return;
        }
        if (views.size >= maxViews) {
            throw new Error('Close a web page before opening another.');
        }
        void add(viewId, url, options).load();
    };
    const detach = (id) => {
        const entry = views.get(id);
        if (!entry) {
            return null;
        }
        const hadFocus = entry.view.webContents?.isFocused() === true;
        window.contentView.removeChildView(entry.view);
        views.delete(id);
        if (hadFocus && !window.webContents.isDestroyed()) {
            window.webContents.focus();
        }
        placements = placements.filter((placement) => placement.viewId !== id);
        publish();
        return entry;
    };
    const close = (id) => {
        detach(id)?.view.webContents.close();
    };
    function stopSharing() {
        for (const tab of shared.values()) {
            tab.stop();
        }
        shared.clear();
    }
    const reset = () => {
        stopSharing();
        mounted = false;
        for (const id of [...views.keys()]) {
            close(id);
        }
        placements = [];
    };
    const viewEntry = (id) => {
        const entry = views.get(id);
        if (!entry) {
            throw new Error('This web page is no longer open.');
        }
        return entry;
    };
    const pageAction = (action, id = focusedId()) => {
        const entry = id !== null && isPlaced(id) ? views.get(id) : undefined;
        if (!entry) {
            return false;
        }
        runPageAction(entry.view.webContents, entry.state, { action }, publish);
        return true;
    };
    const scopedTo = (id) => ({
        viewId: id,
        hasFocusedPage: () => isPlaced(id),
        pageAction: (action) => pageAction(action, id),
    });
    const command = (input) => {
        if (!mounted && input?.kind === 'open') {
            throw new Error('Open a Server before opening web pages.');
        }
        switch (input?.kind) {
            case 'mount':
                mounted = true;
                break;
            case 'open':
                if (input.viewId === undefined) {
                    requestOpen(input.url, null);
                } else {
                    open(browserUrl(input.url), assertViewId(input.viewId), {
                        takesFocus: input.takesFocus !== false,
                    });
                }
                break;
            case 'find': {
                const entry = viewEntry(input.id);
                findInPage(entry.view.webContents, entry.state, input);
                break;
            }
            case 'stop-find': {
                const entry = views.get(input.id);
                if (entry && !entry.view.webContents.isDestroyed()) {
                    stopFindInPage(entry.view.webContents, entry.state, publish);
                }
                break;
            }
            case 'close':
                close(input.id);
                break;
            case 'reset':
                reset();
                break;
            case 'navigate': {
                const id = input.id ?? focusedId();
                if (id === null) {
                    throw new Error('Select a web page first.');
                }
                const entry = viewEntry(id);
                runPageAction(entry.view.webContents, entry.state, input, publish);
                break;
            }
            default:
                throw new Error('Unknown browser command.');
        }
        return snapshot();
    };
    const setLayout = (value) => {
        placements = parseBrowserPlacements(value);
        layout();
    };
    window.on('resize', layout);
    window.on('close', stopSharing);
    window.on('closed', () => {
        const entries = [...views.values()];
        views.clear();
        for (const entry of entries) {
            entry.view.webContents.close();
        }
    });
    window.webContents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
        if (isMainFrame && !isInPlace) {
            stopSharing();
            mounted = false;
            placements = [];
            layout();
        }
    });
    return {
        agent(input) {
            const id = assertViewId(input.id);
            if (!mounted || !/^brw_[a-zA-Z0-9_-]{16}$/u.test(id)) {
                throw new Error('Open the Haus browser in chat.');
            }
            const tab = shared.get(id);
            if (input.kind === 'stop') {
                tab?.stop();
                shared.delete(id);
                return;
            }
            if (input.kind === 'start' && !tab && !views.has(id)) {
                shared.set(
                    id,
                    connectAgentBrowser({
                        window,
                        WebContentsView,
                        page,
                        getSession: () => agentSession(input.profile),
                        domains: input.domains,
                        show: (entry) => {
                            if (entry) {
                                views.set(id, entry);
                            } else {
                                views.delete(id);
                            }
                            layout();
                            publish();
                        },
                    })
                );
                return;
            }
            if (input.kind === 'clear' && tab) {
                shared.delete(id);
                return tab.clear();
            }
            if (input.kind === 'dismiss-popup' && tab) {
                return tab.dismissPopup();
            }
            if (input.kind === 'run' && tab) {
                return tab.run(input.args);
            }
            throw new Error('The shared tab closed.');
        },
        skoolLogin: (id) => {
            assertViewId(id);
            if (!mounted || views.has(id)) {
                throw new Error('Open a new Skool sign-in page.');
            }
            open('https://www.skool.com/login', id, { browserSession: skoolSession(id) });
            return waitForSkoolSession(viewEntry(id).view.webContents);
        },
        capture: (id) => captureBrowserPage(views.get(id), () => isPlaced(id)),
        command,
        open: (value) => {
            if (!mounted) {
                throw new Error('Browser workspace is not mounted.');
            }
            requestOpen(value, null);
        },
        hasFocusedPage: () => focusedId() !== null,
        pageAction: (action) => pageAction(action),
        setLayout,
        snapshot,
    };
}

module.exports = { createBrowserWorkspace };
