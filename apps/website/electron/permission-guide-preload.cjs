'use strict';
const { ipcRenderer } = require('electron');
ipcRenderer.on('guide:side', (_event, side) =>
    document.body.classList.toggle('left', side === 'left')
);
ipcRenderer.once('guide:show', (_event, { pane, steps, draggable, id }) => {
    const override = pane === 'System & App Protection Override';
    const instructions = document.querySelector('#steps');
    document.querySelector('h1').textContent =
        id === 'accessibility' ? 'Let Haus control this Mac' : 'Let Haus see your screen';
    instructions.textContent = steps;
    const bundle = document.querySelector('#bundle');
    bundle.hidden = false;
    bundle.draggable = draggable;
    if (!draggable) {
        bundle.removeAttribute('title');
    }
    if (override) {
        instructions.textContent =
            'Click +, then Override System Protections → Choose Apps. Copy the path to find Haus Computer.';
    }
    if (draggable) {
        bundle.ondragstart = (event) => {
            event.preventDefault();
            ipcRenderer.send('guide:drag');
        };
        instructions.textContent =
            'Turn on Haus Computer in the app list. If it’s missing, drag the icon there first.';
    }
    document.querySelector('#copy').onclick = (event) => {
        ipcRenderer.send('guide:copy');
        event.target.textContent = 'Copied';
        instructions.textContent = override
            ? 'In Choose Apps, press ⌘⇧G, paste the path and press Return. Choose “Control Your Entire Mac and All Apps”.'
            : 'Click + below the app list. Press ⌘⇧G, paste the path and press Return.';
    };
    document.querySelector('#check').onclick = () => ipcRenderer.send('guide:check');
    document.onkeydown = (event) => {
        if (event.key === 'Escape') {
            window.close();
        }
    };
    new ResizeObserver(() =>
        ipcRenderer.send('guide:height', Math.ceil(document.body.getBoundingClientRect().height))
    ).observe(document.body);
});
