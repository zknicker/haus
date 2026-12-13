'use strict';

const viewIdPattern = /^[A-Za-z0-9_-]{1,64}$/;
const serverIdPattern = /^[A-Za-z0-9._:-]{1,128}$/;
const maxBundleTabs = 200;

function isRect(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        ['x', 'y', 'width', 'height'].every((key) => Number.isFinite(value[key])) &&
        value.width >= 0 &&
        value.height >= 0
    );
}

function isPoint(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        Number.isFinite(value.x) &&
        Number.isFinite(value.y)
    );
}

function isServerId(value) {
    return typeof value === 'string' && serverIdPattern.test(value);
}

function isTabRecord(value) {
    return (
        value !== null &&
        typeof value === 'object' &&
        typeof value.id === 'string' &&
        value.id.length > 0 &&
        Array.isArray(value.history?.entries)
    );
}

function isTabBundle(value) {
    if (
        !(
            value !== null &&
            typeof value === 'object' &&
            Array.isArray(value.tabs) &&
            value.tabs.length > 0 &&
            value.tabs.length <= maxBundleTabs &&
            value.tabs.every(isTabRecord)
        )
    ) {
        return false;
    }
    const ids = new Set(value.tabs.map((tab) => tab.id));
    return ids.size === value.tabs.length && ids.has(value.activeTabId);
}

function isStripReport(value) {
    return isServerId(value?.serverId) && isRect(value.rect);
}

function isDragStart(value) {
    return (
        isServerId(value?.serverId) && typeof value.route === 'string' && isTabBundle(value.bundle)
    );
}

function isDetachRequest(value) {
    return (
        isTabBundle(value?.bundle) &&
        typeof value.keepsWindow === 'boolean' &&
        isPoint(value.grab) &&
        isPoint(value.slot) &&
        (value.body === undefined || value.body === null || isPageBounds(value.body))
    );
}

function isPageBounds(value) {
    return (
        isRect(value) &&
        value.x >= 0 &&
        value.y >= 0 &&
        (value.radius === undefined || (Number.isFinite(value.radius) && value.radius >= 0))
    );
}

function browserViewIds(bundle) {
    const ids = bundle.tabs
        .flatMap((tab) => tab.history.entries)
        .flatMap((entry) => {
            const location = entry?.location;
            return location?.kind === 'browser' && viewIdPattern.test(location.viewId ?? '')
                ? [location.viewId]
                : [];
        });
    return [...new Set(ids)];
}

function shownBrowserViewId(bundle) {
    const tab = bundle.tabs.find((candidate) => candidate.id === bundle.activeTabId);
    const location = tab?.history.entries[tab.history.index]?.location;
    return location?.kind === 'browser' && viewIdPattern.test(location.viewId ?? '')
        ? location.viewId
        : null;
}

module.exports = {
    browserViewIds,
    isDetachRequest,
    isDragStart,
    isStripReport,
    isTabBundle,
    shownBrowserViewId,
};
