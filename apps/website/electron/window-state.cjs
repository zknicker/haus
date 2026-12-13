'use strict';

const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');

const minVisibleWidthPx = 200;
const minVisibleHeightPx = 100;

function readWindowState(filePath) {
    try {
        const parsed = JSON.parse(readFileSync(filePath, 'utf8'));
        if (!isBounds(parsed)) {
            return null;
        }

        return { x: parsed.x, y: parsed.y, width: parsed.width, height: parsed.height };
    } catch {
        return null;
    }
}

function writeWindowState(filePath, bounds) {
    if (!isBounds(bounds)) {
        return;
    }

    try {
        mkdirSync(path.dirname(filePath), { recursive: true });
        writeFileSync(
            filePath,
            JSON.stringify({
                x: bounds.x,
                y: bounds.y,
                width: bounds.width,
                height: bounds.height,
            })
        );
    } catch {
        return;
    }
}

function resolveInitialBounds(state, displayWorkAreas, { minWidth, minHeight, defaults }) {
    if (!state || state.width < minWidth || state.height < minHeight) {
        return defaults;
    }

    const visible = displayWorkAreas.some(
        (area) =>
            overlap(state.x, state.width, area.x, area.width) >= minVisibleWidthPx &&
            overlap(state.y, state.height, area.y, area.height) >= minVisibleHeightPx
    );

    return visible ? state : defaults;
}

function overlap(start, length, areaStart, areaLength) {
    return Math.min(start + length, areaStart + areaLength) - Math.max(start, areaStart);
}

function isBounds(value) {
    return (
        typeof value === 'object' &&
        value !== null &&
        Number.isFinite(value.x) &&
        Number.isFinite(value.y) &&
        Number.isFinite(value.width) &&
        Number.isFinite(value.height)
    );
}

module.exports = {
    readWindowState,
    resolveInitialBounds,
    writeWindowState,
};
