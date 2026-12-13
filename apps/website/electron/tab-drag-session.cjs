'use strict';

const { clientPoint, floatingBounds, grabAnchor } = require('./tab-drag-geometry.cjs');
const { browserViewIds, shownBrowserViewId } = require('./tab-drag-reports.cjs');

const followMs = 16;

function createTabDragSession({ source, bundle, deps }) {
    const drag = {
        attached: source,
        anchor: null,
        floating: null,
        floatingReady: false,
        grab: null,
        revealOnReady: false,
        floatingKind: null,
        size: null,
        sourceBounds: null,
        bundle,
        timer: null,
    };
    let ended = false;
    const viewIds = () => browserViewIds(drag.bundle);
    const holder = () => (drag.floatingKind === 'source' ? source : drag.floating);

    const follow = () => {
        if (drag.timer === null) {
            drag.timer = deps.timers.setInterval(tick, followMs);
        }
    };
    const halt = () => {
        if (drag.timer !== null) {
            deps.timers.clearInterval(drag.timer);
            drag.timer = null;
        }
    };
    const showFloating = () => {
        if (drag.floatingKind === 'source') {
            source.setOpacity(1);
            deps.raise(source, { activate: false });
        } else if (drag.floatingReady) {
            drag.floating.showInactive();
        }
    };
    const hideFloating = () => {
        if (drag.floatingKind === 'source') {
            source.setOpacity(0);
        } else {
            drag.floating?.hide();
        }
    };
    const closeFloating = () => {
        const window = drag.floating;
        if (window && !window.isDestroyed()) {
            deps.timers.setImmediate(() => window.isDestroyed() || window.close());
        }
    };

    function tick() {
        const point = deps.screen.getCursorScreenPoint();
        if (drag.attached) {
            if (drag.attached !== source) {
                deps.send(drag.attached, { kind: 'move', point: toClient(drag.attached, point) });
            }
            return;
        }
        if (drag.floating.isDestroyed()) {
            abort();
            return;
        }
        drag.floating.setBounds(floatingBounds(point, drag.anchor, drag.size));
        const target = deps.bandAt(point, drag.floating);
        if (target && deps.canTransfer(holder(), target, viewIds())) {
            attach(target, point);
        }
    }

    function attach(window, point) {
        const from = holder();
        hideFloating();
        drag.attached = window;
        deps.raise(window, { activate: false });
        deps.send(window, {
            bundle: drag.bundle,
            grab: drag.grab,
            kind: 'attach',
            point: toClient(window, point),
        });
        deps.transfer(from, window, viewIds());
        if (window === source) {
            halt();
        }
    }

    function detach(window, request) {
        drag.bundle = request.bundle;
        drag.grab = request.grab;
        const frame = window.getBounds();
        drag.anchor = grabAnchor(
            { content: window.getContentBounds(), frame, zoom: zoomOf(window) },
            request.slot,
            request.grab
        );
        drag.attached = null;
        const keepsTab = request.keepsWindow && window === source && drag.floating === null;
        if (keepsTab) {
            drag.floating = source;
            drag.floatingKind = 'source';
            drag.sourceBounds = frame;
        } else if (drag.floating === null) {
            const point = deps.screen.getCursorScreenPoint();
            drag.size = { height: frame.height, width: frame.width };
            drag.floatingKind = 'new';
            drag.floating = deps.openFloating({
                bounds: floatingBounds(point, drag.anchor, drag.size),
                onReady: () => {
                    drag.floatingReady = true;
                    if (drag.revealOnReady) {
                        deps.raise(drag.floating, { activate: true });
                    } else if (!(ended || drag.attached)) {
                        drag.floating.showInactive();
                    }
                },
                bundle: drag.bundle,
            });
        }
        drag.size ??= { height: frame.height, width: frame.width };
        if (!keepsTab) {
            deps.transfer(window, holder(), viewIds(), shownPage(request.body));
        }
        showFloating();
        follow();
        tick();
        return { keepsTab };
    }

    function shownPage(body) {
        const viewId = shownBrowserViewId(drag.bundle);
        return drag.floatingKind === 'new' && body && viewId ? { bounds: body, viewId } : undefined;
    }

    function end(outcome) {
        if (ended) {
            return;
        }
        ended = true;
        halt();
        const { attached } = drag;
        if (outcome === 'cancel') {
            undo(attached);
        } else {
            land(attached);
        }
        deps.onEnd();
    }

    function land(attached) {
        if (attached && attached !== source) {
            deps.send(attached, { kind: 'release' });
            deps.raise(attached, { activate: true });
            closeFloating();
        } else if (attached === source) {
            deps.raise(source, { activate: true });
            if (drag.floatingKind === 'new') {
                closeFloating();
            }
        } else if (drag.floatingKind === 'new') {
            drag.revealOnReady = !drag.floatingReady;
            if (drag.floatingReady) {
                deps.raise(drag.floating, { activate: true });
            }
        } else {
            deps.raise(source, { activate: true });
        }
    }

    function undo(attached) {
        if (attached === source) {
            if (drag.floatingKind === 'new') {
                closeFloating();
            }
            return;
        }
        if (attached) {
            deps.send(attached, {
                kind: 'withdraw',
                tabIds: drag.bundle.tabs.map((tab) => tab.id),
            });
        }
        if (drag.floatingKind === 'source') {
            deps.transfer(attached ?? holder(), source, viewIds());
            source.setOpacity(1);
            source.setBounds(drag.sourceBounds);
            return;
        }
        deps.send(source, { bundle: drag.bundle, kind: 'restore' });
        deps.transfer(attached ?? holder(), source, viewIds());
        closeFloating();
    }

    function abort() {
        if (ended) {
            return;
        }
        ended = true;
        halt();
        if (drag.attached && drag.attached !== source && !drag.attached.isDestroyed()) {
            deps.send(drag.attached, { kind: 'end' });
        }
        if (!source.isDestroyed()) {
            if (drag.floatingKind === 'source') {
                source.setOpacity(1);
            }
            deps.send(source, { kind: 'end' });
        }
        if (drag.floatingKind === 'new' && drag.floating && !drag.floating.isDestroyed()) {
            if (drag.attached) {
                closeFloating();
            } else {
                drag.revealOnReady = !drag.floatingReady;
                showFloating();
            }
        }
        deps.onEnd();
    }

    return {
        abort,
        detach,
        end,
        involves: (window) => [source, drag.attached, drag.floating].includes(window),
        isAttachedTo: (window) => drag.attached === window,
        source,
        state: () => ({ ...drag, ended }),
    };
}

function toClient(window, point) {
    return clientPoint(window.getContentBounds(), point, zoomOf(window));
}

function zoomOf(window) {
    return window.webContents.getZoomFactor?.() ?? 1;
}

module.exports = { createTabDragSession };
