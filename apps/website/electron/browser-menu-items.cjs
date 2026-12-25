'use strict';

function closeMenuItems(run) {
    return [
        {
            accelerator: 'CmdOrCtrl+W',
            click: () => run('close'),
            id: 'close',
            label: 'Close',
        },
        {
            accelerator: 'CmdOrCtrl+Shift+W',
            click: () => run('close-window'),
            id: 'close-window',
            label: 'Close Window',
        },
    ];
}

function windowMenu(platform = process.platform) {
    return platform === 'darwin'
        ? { role: 'windowMenu' }
        : { label: 'Window', submenu: [{ role: 'minimize' }] };
}

function zoomMenuItems(run) {
    return [
        {
            accelerator: 'CmdOrCtrl+0',
            click: () => run('zoom-reset'),
            id: 'zoom-reset',
            label: 'Actual Size',
        },
        {
            accelerator: 'CmdOrCtrl+=',
            click: () => run('zoom-in'),
            id: 'zoom-in',
            label: 'Zoom In',
        },
        {
            accelerator: 'CmdOrCtrl+Plus',
            click: () => run('zoom-in'),
            label: 'Zoom In',
            visible: false,
        },
        {
            accelerator: 'CmdOrCtrl+-',
            click: () => run('zoom-out'),
            id: 'zoom-out',
            label: 'Zoom Out',
        },
    ];
}

module.exports = { closeMenuItems, windowMenu, zoomMenuItems };
