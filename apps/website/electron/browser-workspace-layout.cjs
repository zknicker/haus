'use strict';

const viewIdPattern = /^[A-Za-z0-9_-]{1,64}$/;
const maxPlacements = 8;

function assertViewId(value) {
    if (typeof value !== 'string' || !viewIdPattern.test(value)) {
        throw new Error('Invalid browser view id.');
    }
    return value;
}

function parseBrowserPlacements(value) {
    if (!Array.isArray(value) || value.length > maxPlacements) {
        throw new Error('Invalid browser layout.');
    }
    const seen = new Set();
    let focused = 0;
    const placements = value.map((item) => {
        if (!(item && typeof item === 'object' && isBounds(item.bounds))) {
            throw new Error('Invalid browser bounds.');
        }
        const viewId = assertViewId(item.viewId);
        if (seen.has(viewId)) {
            throw new Error('A browser view can be placed once.');
        }
        seen.add(viewId);
        if (item.focused === true) {
            focused += 1;
        }
        return { viewId, bounds: item.bounds, focused: item.focused === true };
    });
    if (focused > 1) {
        throw new Error('Only one browser view can be focused.');
    }
    return placements;
}

function applyBrowserPlacements(window, views, placements) {
    const [width, height] = window.getContentSize();
    const zoom = window.webContents.getZoomFactor?.() ?? 1;
    const placed = new Map(placements.map((placement) => [placement.viewId, placement]));
    for (const [id, entry] of views) {
        const placement = placed.get(id);
        entry.view.setVisible(placement !== undefined);
        if (!placement) {
            continue;
        }
        const { bounds } = placement;
        const x = Math.min(width, Math.max(0, Math.round(bounds.x * zoom)));
        const y = Math.min(height, Math.max(0, Math.round(bounds.y * zoom)));
        entry.view.setBounds({
            x,
            y,
            width: Math.max(0, Math.min(width - x, Math.round(bounds.width * zoom))),
            height: Math.max(0, Math.min(height - y, Math.round(bounds.height * zoom))),
        });
        entry.view.setBorderRadius(Math.round((bounds.radius ?? 0) * zoom));
    }
}

function isBounds(value) {
    return Boolean(
        value &&
        ['x', 'y', 'width', 'height'].every(
            (key) => Number.isFinite(value[key]) && value[key] >= 0
        ) &&
        (value.radius === undefined || (Number.isFinite(value.radius) && value.radius >= 0))
    );
}

module.exports = { applyBrowserPlacements, assertViewId, parseBrowserPlacements };
