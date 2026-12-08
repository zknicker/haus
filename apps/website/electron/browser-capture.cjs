'use strict';

const jpegQuality = 85;

async function captureBrowserPage(tab, isCurrent) {
    const contents = tab?.view.webContents;
    if (!contents || contents.isDestroyed() || contents.isCrashed() || tab.state.error) {
        return null;
    }
    const url = contents.getURL();
    if (!/^https?:/i.test(url)) {
        return null;
    }
    let image;
    try {
        image = await contents.capturePage();
    } catch {
        return null;
    }
    if (!isCurrent() || contents.isDestroyed() || contents.getURL() !== url || image.isEmpty()) {
        return null;
    }
    return `data:image/jpeg;base64,${image.toJPEG(jpegQuality).toString('base64')}`;
}

module.exports = { captureBrowserPage };
