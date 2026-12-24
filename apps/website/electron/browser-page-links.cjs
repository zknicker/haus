'use strict';

const { browserUrl } = require('./browser-url.cjs');
const { isExternalBrowserUrl } = require('./external-link-handlers.cjs');

function isWebUrl(value) {
    try {
        browserUrl(value);
        return true;
    } catch {
        return false;
    }
}

function isMailUrl(value) {
    return isExternalBrowserUrl(value) && new URL(value).protocol === 'mailto:';
}

function installBrowserPageLinks(contents, { openExternal, openPage, openPopup, onNavigate }) {
    const guard = (event, target, userNavigation) => {
        if (isWebUrl(target)) {
            onNavigate();
            return;
        }
        event.preventDefault();
        if (userNavigation && isMailUrl(target)) {
            void openExternal(target);
        }
    };
    contents.on('will-navigate', (event, target) => guard(event, target, true));
    contents.on('will-redirect', (event, target) => guard(event, target, false));
    contents.setWindowOpenHandler(({ url, disposition }) => {
        if (isWebUrl(url)) {
            const background = disposition === 'background-tab';
            const createWindow = openPopup(url, { background });
            if (createWindow) {
                return { action: 'allow', createWindow, outlivesOpener: true };
            }
            openPage(url, { background });
        } else if (isMailUrl(url)) {
            void openExternal(url);
        }
        return { action: 'deny' };
    });
}

module.exports = { installBrowserPageLinks, isMailUrl, isWebUrl };
