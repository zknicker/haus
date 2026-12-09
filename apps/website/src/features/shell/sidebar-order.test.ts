import { expect, test } from 'bun:test';
import {
    orderSidebarIds,
    placeGroupOrder,
    readSidebarOrder,
    sidebarOrderKey,
    writeSidebarOrder,
} from './sidebar-order.ts';

test('restores known rows and appends unplaced rows in their incoming order', () => {
    expect(orderSidebarIds(['one', 'two', 'three', 'four'], ['two', 'gone', 'one'])).toEqual([
        'two',
        'one',
        'three',
        'four',
    ]);
});

test('Captains and Projects keep separate orders per Server', () => {
    expect(sidebarOrderKey('captains', 'srv_1')).toBe('haus.sidebar.captains.srv_1');
    expect(sidebarOrderKey('projects', 'srv_1')).toBe('haus.sidebar.channels.srv_1');
});

test('reordering one folder keeps every other row in its slot', () => {
    expect(placeGroupOrder(['a', 'b', 'c', 'd', 'e'], ['d', 'b'])).toEqual([
        'a',
        'd',
        'c',
        'b',
        'e',
    ]);
});

test('a saved order reads back for the next mount, ignoring junk', () => {
    let stored = '';
    writeSidebarOrder({ setItem: (_key, value) => (stored = value) }, 'k', ['agt_b', 'agt_a']);
    expect(
        orderSidebarIds(
            ['agt_a', 'agt_b', 'agt_c'],
            readSidebarOrder({ getItem: () => stored }, 'k')
        )
    ).toEqual(['agt_b', 'agt_a', 'agt_c']);
    expect(readSidebarOrder({ getItem: () => JSON.stringify(['b', 1, 'b']) }, 'k')).toEqual(['b']);
    expect(readSidebarOrder({ getItem: () => '{' }, 'k')).toEqual([]);
});
