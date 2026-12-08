import { expect, test } from 'bun:test';
import {
    applyCreate,
    applyDelete,
    applyMove,
    applyRename,
} from '../../hooks/members/captain-folder-cache.ts';
import { groupCaptains } from './captain-groups.ts';

const captains = ['a', 'b', 'c', 'd'];

test('without folders every unpinned Captain is a loose row', () => {
    expect(groupCaptains(captains, ['c', 'b'], null)).toEqual({
        folders: [],
        loose: ['b', 'c'],
        pinned: ['a', 'd'],
    });
});

test('a pinned Captain stays a tile even when filed, and empty folders still show', () => {
    const folders = [
        { agentIds: ['a', 'd'], id: 'f1', name: 'Ops' },
        { agentIds: [], id: 'f2', name: 'Empty' },
    ];
    expect(groupCaptains(captains, ['b', 'c', 'd'], folders)).toEqual({
        folders: [
            { agentIds: ['d'], id: 'f1', name: 'Ops' },
            { agentIds: [], id: 'f2', name: 'Empty' },
        ],
        loose: ['b', 'c'],
        pinned: ['a'],
    });
});

test('folder rows keep the sidebar order, not the folder’s id order', () => {
    const folders = [{ agentIds: ['a', 'c'], id: 'f1', name: 'Ops' }];
    expect(groupCaptains(['c', 'b', 'a'], ['a', 'b', 'c'], folders).folders[0]?.agentIds).toEqual([
        'c',
        'a',
    ]);
});

test('the optimistic writes keep a Captain in at most one folder', () => {
    const start = { folders: [{ agentIds: ['a'], id: 'f1', name: 'Ops' }] };
    const created = applyCreate(start, 'f2', ' Research ', 'a');
    expect(created).toEqual({
        folders: [
            { agentIds: [], id: 'f1', name: 'Ops' },
            { agentIds: ['a'], id: 'f2', name: 'Research' },
        ],
    });
    expect(applyMove(created, 'a', 'f1').folders.map((folder) => folder.agentIds)).toEqual([
        ['a'],
        [],
    ]);
    expect(applyMove(created, 'a', null).folders.every((f) => f.agentIds.length === 0)).toBe(true);
    expect(applyRename(created, 'f1', 'Ops 2').folders[0]?.name).toBe('Ops 2');
    expect(applyDelete(created, 'f1').folders.map((folder) => folder.id)).toEqual(['f2']);
});
