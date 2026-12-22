import { afterAll, beforeAll, expect, test } from 'bun:test';
import * as React from 'react';
import { installFakeDom } from '../test-support/fake-dom.ts';
import { type LoadedModule, loadedModule, useLoadedModule } from './loaded-module.ts';

let restore: () => void;
beforeAll(() => {
    restore = installFakeDom();
});
afterAll(() => restore());

interface Page {
    title: string;
}

async function draw(source: LoadedModule<Page>) {
    const { createRoot } = await import('react-dom/client');
    const drawn: string[] = [];
    function Route() {
        drawn.push(useLoadedModule(source)?.title ?? 'blank');
        return null;
    }
    const root = createRoot(document.createElement('div'));
    React.act(() => root.render(<Route />));
    return { close: () => React.act(() => root.unmount()), drawn };
}

test('a page whose code has loaded draws in its first render', async () => {
    const source = loadedModule(async () => ({ title: 'Work' }));
    await source();

    const page = await draw(source);

    expect(page.drawn).toEqual(['Work']);
    page.close();
});

test('a page opened before its code draws as soon as the code lands', async () => {
    let land: (page: Page) => void = () => undefined;
    const source = loadedModule(() => new Promise<Page>((resolve) => (land = resolve)));

    const page = await draw(source);
    expect(page.drawn).toEqual(['blank']);
    await React.act(async () => land({ title: 'Work' }));

    expect(page.drawn).toEqual(['blank', 'Work']);
    page.close();
});

test('a preload and a navigation share one import', async () => {
    let loads = 0;
    const source = loadedModule(async () => {
        loads += 1;
        return { title: 'Work' };
    });

    source.preload();
    expect(source()).toBe(source());
    await source();

    expect(loads).toBe(1);
});

test('a page opened after a failed preload loads its code again', async () => {
    let loads = 0;
    const source = loadedModule(async () => {
        loads += 1;
        if (loads === 1) {
            throw new Error('dev server restarted');
        }
        return { title: 'Work' };
    });
    await expect(source()).rejects.toThrow('dev server restarted');

    const page = await draw(source);
    await React.act(async () => undefined);

    expect(page.drawn).toEqual(['blank', 'Work']);
    page.close();
});
