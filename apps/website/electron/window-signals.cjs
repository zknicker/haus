'use strict';

function forwardWindowSignals(window) {
    window.on('focus', () => {
        window.webContents.send('desktop:window:focus-state', true);
    });

    window.on('blur', () => {
        window.webContents.send('desktop:window:focus-state', false);
    });

    if (process.platform === 'darwin') {
        // WARNING: Electron reports the AppKit swipe convention, so the back gesture arrives as 'left'; verified on device, do not flip it.
        window.on('swipe', (_event, direction) => {
            if (direction === 'left') {
                window.webContents.send('desktop:window:history', 'back');
            } else if (direction === 'right') {
                window.webContents.send('desktop:window:history', 'forward');
            }
        });
    }
}

module.exports = { forwardWindowSignals };
