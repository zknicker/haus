'use strict';

const faviconPattern = /^(https?:\/\/|data:image\/)/i;

function trackBrowserFavicon(contents, state, update) {
    contents.on('did-navigate', () => {
        state.faviconUrl = null;
    });
    contents.on('page-favicon-updated', (_event, favicons) => {
        state.faviconUrl = favicons.find((value) => faviconPattern.test(value)) ?? null;
        update();
    });
}

module.exports = { trackBrowserFavicon };
