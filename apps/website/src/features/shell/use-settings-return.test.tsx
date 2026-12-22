import { afterAll, beforeAll, expect, test } from 'bun:test';
import * as React from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router-dom';
import { installFakeDom } from '../../test-support/fake-dom.ts';
import { useSettingsReturn } from './use-settings-return.ts';

let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
});
afterAll(() => restoreDom());

const fallback = '/s/one/chats/all';

test('Settings goes back to the page the person came from, through every section', async () => {
    expect(
        await returnAfter('/s/one/issues/GEN-1?view=board#activity', [
            '/s/one/settings',
            '/s/one/settings/usage',
        ])
    ).toBe('/s/one/issues/GEN-1?view=board#activity');
});

test('the last page outside Settings wins', async () => {
    expect(
        await returnAfter('/s/one/issues', [
            '/s/one/settings',
            '/s/one/tasks/pzqrgv10',
            '/s/one/settings/usage',
        ])
    ).toBe('/s/one/tasks/pzqrgv10');
});

test('Settings opened directly goes back to the fallback', async () => {
    expect(await returnAfter('/s/one/settings/usage', [])).toBe(fallback);
});

test("Settings of another Server never goes back to the first Server's page", async () => {
    expect(await returnAfter('/s/one/issues', ['/s/two/settings/usage'])).toBe(fallback);
});

async function returnAfter(first: string, visits: string[]) {
    const { act } = React;
    const { createRoot } = await import('react-dom/client');
    let route = '';
    function Shell() {
        const [, , slug = ''] = useLocation().pathname.split('/');
        route = useSettingsReturn(slug, fallback);
        return null;
    }
    const router = createMemoryRouter([{ element: <Shell />, path: '*' }], {
        initialEntries: [first],
    });
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(<RouterProvider router={router} />));
    for (const visit of visits) {
        await act(async () => router.navigate(visit));
    }
    await act(async () => root.unmount());
    return route;
}
