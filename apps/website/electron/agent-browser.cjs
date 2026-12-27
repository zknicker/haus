'use strict';

const { runPageCommand } = require('./agent-page.cjs');
const { browserUrl } = require('./browser-url.cjs');
const { createBrowserView } = require('./browser-workspace-view.cjs');

function protectSession(session, domains) {
    let stopped = false;
    session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.setPermissionCheckHandler(() => false);
    const preventDownload = (event) => event.preventDefault();
    session.on('will-download', preventDownload);
    const denied = (url) => {
        const host = URL.parse(url)?.hostname.toLowerCase().replace(/\.+$/gu, '');
        return (
            stopped ||
            Boolean(
                host && domains.some((domain) => host === domain || host.endsWith('.' + domain))
            )
        );
    };
    session.webRequest.onBeforeRequest((details, callback) =>
        callback({ cancel: denied(details.url) })
    );
    return {
        denied,
        stop: () => {
            stopped = true;
            session.off('will-download', preventDownload);
        },
    };
}

const activeTabs = new WeakMap();

function agentBrowser({ window, WebContentsView, session, page, domains, show }) {
    activeTabs.get(session)?.();
    const guard = protectSession(session, domains);
    const stack = [];
    let referenceBase = 0;
    let busy = false;
    let ended = false;
    function display() {
        const current = stack.at(-1);
        for (const entry of stack) {
            if (entry !== current) {
                entry.view.setVisible(false);
            }
        }
        if (current) {
            current.state.popup = stack.length > 1;
        }
        show(current);
    }
    function closed(entry) {
        const index = stack.indexOf(entry);
        if (index < 0) {
            return;
        }
        stack.splice(index, 1);
        window.contentView.removeChildView(entry.view);
        display();
    }
    function add(url, webContents) {
        const host = {
            window,
            isLive: (entry) => stack.at(-1) === entry,
            publish: display,
            requestOpen: () => undefined,
            onFocus: () => undefined,
            onClosed: closed,
            runShortcut: () => false,
            openPopup: () => null,
        };
        const entry = createBrowserView(host, url, {
            WebContentsView,
            browserSession: session,
            page: { ...page, openExternal: async () => undefined },
            takesFocus: false,
            webContents,
        });
        const contents = entry.view.webContents;
        contents.setWindowOpenHandler(({ url: target }) => {
            if (ended || stack.length >= 5 || stack.at(-1) !== entry || guard.denied(target)) {
                return { action: 'deny' };
            }
            if (target !== 'about:blank' && !/^https?:\/\//iu.test(target)) {
                return { action: 'deny' };
            }
            return { action: 'allow', createWindow: (options) => add(target, options.webContents) };
        });
        stack.push(entry);
        window.contentView.addChildView(entry.view);
        display();
        return contents;
    }
    async function run(args) {
        if (ended || busy) {
            throw new Error('The browser is busy or closed.');
        }
        busy = true;
        try {
            let contents = stack.at(-1)?.view.webContents;
            if (['open', 'goto', 'navigate'].includes(args[0])) {
                const url = browserUrl(args[1]);
                if (guard.denied(url)) {
                    throw new Error('This site requires its assigned device.');
                }
                contents ??= add(url);
            }
            if (!contents) {
                throw new Error('Open a website in the Haus browser first.');
            }
            if (args[0] === 'snapshot') {
                referenceBase += 250;
            }
            const result = await runPageCommand(contents, args, referenceBase - 250);
            return String(result).slice(0, 19000);
        } finally {
            busy = false;
        }
    }
    function stop() {
        if (ended) {
            return;
        }
        ended = true;
        activeTabs.delete(session);
        guard.stop();
        for (const entry of stack.splice(0).reverse()) {
            window.contentView.removeChildView(entry.view);
            if (!entry.view.webContents.isDestroyed()) {
                entry.view.webContents.close({ waitForBeforeUnload: false });
            }
        }
        show(undefined);
        void session.closeAllConnections().catch(() => undefined);
    }
    async function clear() {
        if (ended) {
            throw new Error('The shared tab closed.');
        }
        stop();
        await Promise.all([session.clearStorageData(), session.clearCache()]);
    }
    function dismissPopup() {
        if (stack.length > 1) {
            stack.at(-1).view.webContents.close({ waitForBeforeUnload: false });
        }
    }
    activeTabs.set(session, stop);
    return { run, stop, clear, dismissPopup };
}

function connectAgentBrowser({ getSession, ...options }) {
    let tab;
    const open = () => {
        tab ??= agentBrowser({ ...options, session: getSession() });
        return tab;
    };
    return {
        run: (args) => open().run(args),
        stop: () => tab?.stop(),
        clear: () => open().clear(),
        dismissPopup: () => tab?.dismissPopup(),
    };
}

module.exports = { agentBrowser, connectAgentBrowser };
