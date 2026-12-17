'use strict';

let quitting = false;

function markQuitting() {
    quitting = true;
}

function shouldHideInsteadOfClose({ isQuitting, platform, windowCount }) {
    return platform === 'darwin' && !isQuitting && windowCount <= 1;
}

function hideLastWindowOnClose(window, windowCount) {
    window.on('close', (event) => {
        const hide = shouldHideInsteadOfClose({
            isQuitting: quitting,
            platform: process.platform,
            windowCount: windowCount(),
        });
        if (hide) {
            event.preventDefault();
            window.hide();
        }
    });
}

function showWindow(app, window) {
    if (!window || window.isDestroyed() || window.isFocusable?.() === false) {
        return;
    }
    if (window.isMinimized()) {
        window.restore();
    }
    window.show();
    window.focus();
    app.focus({ steal: true });
}

module.exports = { hideLastWindowOnClose, markQuitting, shouldHideInsteadOfClose, showWindow };
