import { afterEach, beforeEach } from 'bun:test';
import { toastQueue } from '@heroui/react';

export function installNotices() {
    beforeEach(clearNotices);
    afterEach(clearNotices);
}

export function shownNotices() {
    return toastQueue.visibleToasts.map(({ content }) => content.description);
}

function clearNotices() {
    const scope = globalThis as { matchMedia?: unknown };
    const { matchMedia } = scope;
    scope.matchMedia = () => ({ matches: true });
    toastQueue.clear();
    scope.matchMedia = matchMedia;
}
