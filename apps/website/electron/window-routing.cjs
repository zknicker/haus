'use strict';

const appRoutePrefixes = [
    '/activity',
    '/chats',
    '/design',
    '/members',
    '/reminders',
    '/search',
    '/tasks',
    '/settings',
];
const serverRoutePattern = /^\/s\/[A-Za-z0-9._~-]+(?:[/?#]|$)/u;
const routeProbeOrigin = 'https://haus.invalid';
const defaultWindowWidth = 1440;
const defaultWindowHeight = 960;
const defaultWindowOffsetPx = 36;
const openedFromWindowArgument = '--haus-opened-from-window';

function isSafeWindowRoute(route) {
    if (typeof route !== 'string' || /[\\\u0000-\u001f]/u.test(route)) {
        return false;
    }
    const known =
        serverRoutePattern.test(route) ||
        appRoutePrefixes.some(
            (prefix) => route.startsWith(prefix) && /^(?:[/?#]|$)/u.test(route.slice(prefix.length))
        );
    return known && new URL(route, routeProbeOrigin).origin === routeProbeOrigin;
}

function nextWindowBounds(openerBounds, options = {}) {
    const offset = options.offset ?? defaultWindowOffsetPx;
    const width = options.width ?? defaultWindowWidth;
    const height = options.height ?? defaultWindowHeight;

    if (!openerBounds) {
        return { width, height, x: undefined, y: undefined };
    }

    return {
        width: openerBounds.width,
        height: openerBounds.height,
        x: openerBounds.x + offset,
        y: openerBounds.y + offset,
    };
}

function buildWindowUrl(appUrl, route) {
    if (!route) {
        return appUrl;
    }
    const url = new URL('/', appUrl);
    url.hash = route;
    return url.toString();
}

function openerArguments({ opener } = {}) {
    return opener ? [openedFromWindowArgument] : [];
}

function isOpenedFromWindow(argv) {
    return Array.isArray(argv) && argv.includes(openedFromWindowArgument);
}

module.exports = {
    buildWindowUrl,
    isOpenedFromWindow,
    isSafeWindowRoute,
    nextWindowBounds,
    openerArguments,
};
