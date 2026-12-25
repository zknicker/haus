'use strict';

const { describe, expect, test } = require('bun:test');
const { captureBrowserPage } = require('./browser-capture.cjs');

function fakeImage({ empty = false } = {}) {
    return {
        isEmpty: () => empty,
        toJPEG: (quality) => Buffer.from(`jpeg:${quality}`),
    };
}

function fakePage({ url = 'https://example.com/', capture = async () => fakeImage() } = {}) {
    const contents = {
        url,
        destroyed: false,
        crashed: false,
        captures: 0,
        getURL: () => contents.url,
        isDestroyed: () => contents.destroyed,
        isCrashed: () => contents.crashed,
        capturePage: () => {
            contents.captures += 1;
            return capture(contents);
        },
    };
    return { view: { webContents: contents }, state: { error: null } };
}

describe('browser page capture', () => {
    test('a painted web page becomes an inline JPEG', async () => {
        const page = fakePage();
        const image = await captureBrowserPage(page, () => true);
        expect(image).toBe(`data:image/jpeg;base64,${Buffer.from('jpeg:85').toString('base64')}`);
    });

    test('pages with nothing trustworthy to show are never captured', async () => {
        const blank = fakePage({ url: 'about:blank' });
        const crashed = fakePage();
        crashed.view.webContents.crashed = true;
        const failed = fakePage();
        failed.state.error = 'Offline';
        const closed = fakePage();
        closed.view.webContents.destroyed = true;
        for (const page of [blank, crashed, failed, closed, undefined]) {
            expect(await captureBrowserPage(page, () => true)).toBeNull();
            expect(page?.view.webContents.captures ?? 0).toBe(0);
        }
    });

    test('empty frames and capture failures fall back quietly', async () => {
        const empty = fakePage({ capture: async () => fakeImage({ empty: true }) });
        const failing = fakePage({
            capture: async () => {
                throw new Error('GPU lost');
            },
        });
        expect(await captureBrowserPage(empty, () => true)).toBeNull();
        expect(await captureBrowserPage(failing, () => true)).toBeNull();
    });

    test('a capture that finishes after the page stops being current or navigates is discarded', async () => {
        let current = true;
        const switched = fakePage({
            capture: async () => {
                current = false;
                return fakeImage();
            },
        });
        expect(await captureBrowserPage(switched, () => current)).toBeNull();
        const navigated = fakePage({
            capture: async (contents) => {
                contents.url = 'https://example.com/next';
                return fakeImage();
            },
        });
        expect(await captureBrowserPage(navigated, () => true)).toBeNull();
        const closed = fakePage({
            capture: async (contents) => {
                contents.destroyed = true;
                return fakeImage();
            },
        });
        expect(await captureBrowserPage(closed, () => true)).toBeNull();
    });
});
