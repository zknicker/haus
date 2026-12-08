'use strict';

function tabMenuItems(run) {
    return [
        {
            accelerator: 'CmdOrCtrl+T',
            click: () => run('new-tab'),
            id: 'new-tab',
            label: 'New Tab',
        },
        {
            accelerator: 'CmdOrCtrl+Shift+T',
            click: () => run('reopen-tab'),
            id: 'reopen-tab',
            label: 'Reopen Closed Tab',
        },
        { type: 'separator' },
        {
            accelerator: 'CmdOrCtrl+W',
            click: () => run('close-tab'),
            id: 'close-tab',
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

// WARNING: Off macOS the stock `windowMenu` role adds Close (Ctrl+W), which closes the window before File > Close can close a tab.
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

module.exports = { tabMenuItems, windowMenu, zoomMenuItems };
