'use strict';

const stripHitSlopPx = 6;

function stripScreenRect(content, rect, zoom = 1) {
    return {
        x: content.x + rect.x * zoom,
        y: content.y + rect.y * zoom,
        width: rect.width * zoom,
        height: rect.height * zoom,
    };
}

function clientPoint(content, point, zoom = 1) {
    return { x: (point.x - content.x) / zoom, y: (point.y - content.y) / zoom };
}

function bandUnderCursor(windows, point, { excludeId, serverId }) {
    const front = windows.find(
        (entry) =>
            entry.id !== excludeId && (contains(entry.content, point, 0) || overBand(entry, point))
    );
    if (!(front && overBand(front, point) && front.serverId === serverId)) {
        return null;
    }
    return front.id;
}

function grabAnchor({ frame, content, zoom = 1 }, slot, grab) {
    return {
        x: content.x - frame.x + (slot.x + grab.x) * zoom,
        y: content.y - frame.y + (slot.y + grab.y) * zoom,
    };
}

function floatingBounds(point, anchor, size) {
    return {
        x: Math.round(point.x - anchor.x),
        y: Math.round(point.y - anchor.y),
        width: size.width,
        height: size.height,
    };
}

function overBand(entry, point) {
    if (!entry.strip) {
        return false;
    }
    return contains(stripScreenRect(entry.content, entry.strip, entry.zoom), point, stripHitSlopPx);
}

function contains(rect, point, slop) {
    return (
        point.x >= rect.x &&
        point.x <= rect.x + rect.width &&
        point.y >= rect.y - slop &&
        point.y <= rect.y + rect.height + slop
    );
}

module.exports = { bandUnderCursor, clientPoint, floatingBounds, grabAnchor, stripScreenRect };
