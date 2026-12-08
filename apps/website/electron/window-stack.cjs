'use strict';

function trackWindowStack({ app, BrowserWindow, onClosed = () => undefined }) {
    let stack = [];
    const raise = (window) => {
        stack = [window, ...stack.filter((entry) => entry !== window)];
    };
    app.on('browser-window-created', (_event, window) => {
        raise(window);
        window.once('closed', () => {
            stack = stack.filter((entry) => entry !== window);
            onClosed(window);
        });
    });
    app.on('browser-window-focus', (_event, window) => raise(window));
    return {
        raise,
        frontToBack: () => {
            const all = BrowserWindow.getAllWindows();
            const known = stack.filter((window) => all.includes(window));
            return [...known, ...all.filter((window) => !known.includes(window))];
        },
    };
}

module.exports = { trackWindowStack };
