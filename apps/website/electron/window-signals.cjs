'use strict';

function forwardWindowSignals(window) {
    window.on('focus', () => {
        window.webContents.send('desktop:window:focus-state', true);
    });

    window.on('blur', () => {
        window.webContents.send('desktop:window:focus-state', false);
    });

    if (process.platform === 'darwin') {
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
