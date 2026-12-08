import { expect, test } from 'bun:test';
import type { ArtifactCreator } from '@haus/api';
import {
    canDeleteArtifact,
    fileActions,
    folderActions,
    libraryAreaActions,
    selectionActions,
} from './artifact-actions.ts';

const ids = (actions: readonly { id: string }[]) => actions.map((action) => action.id);
const web = { canOpenInTab: false, canShowInFolder: false };
const open = { ...web, canDelete: false, canDisablePublicLink: false };

test('file actions follow the place, the window, and what this viewer may run', () => {
    const everything = { canDelete: true, canDisablePublicLink: true };

    expect(ids(fileActions('library', open))).toEqual([
        'open',
        'download',
        'copy-link',
        'copy-public-link',
        'copy-path',
        'rename',
        'move',
        'history',
    ]);
    expect(
        ids(fileActions('library', { ...everything, canOpenInTab: true, canShowInFolder: true }))
    ).toEqual([
        'open',
        'open-new-tab',
        'show-in-folder',
        'download',
        'copy-link',
        'copy-public-link',
        'disable-public-link',
        'copy-path',
        'rename',
        'move',
        'history',
        'delete',
    ]);
    const viewer = fileActions('viewer', open);
    expect(ids(viewer)).not.toContain('open');
    expect(ids(viewer)).toContain('copy-revision-link');
    expect(viewer.find((action) => action.id === 'rename')?.label).toBe('Rename…');
});

test('folders and the empty area offer only what fits a fixed root or a drop target', () => {
    expect(ids(folderActions({ ...web, isFixed: false }))).toEqual([
        'open',
        'download',
        'copy-link',
        'copy-path',
        'rename',
        'move',
        'recently-deleted',
    ]);
    expect(ids(folderActions({ ...web, isFixed: true }))).toEqual([
        'open',
        'download',
        'copy-link',
        'copy-path',
        'recently-deleted',
    ]);
    expect(ids(libraryAreaActions({ acceptsFiles: true }))).toEqual([
        'upload-files',
        'upload-folder',
        'recently-deleted',
    ]);
    expect(ids(libraryAreaActions({ acceptsFiles: false }))).toEqual(['recently-deleted']);
});

test('a selection offers Delete once any selected file may be deleted', () => {
    expect(ids(selectionActions({ deletable: 0 }))).toEqual(['download', 'copy-links', 'move']);
    expect(ids(selectionActions({ deletable: 2 }))).toEqual([
        'download',
        'copy-links',
        'move',
        'delete',
    ]);
});

test('members delete only their own files; Owners and Admins delete anyone’s', () => {
    const mine: ArtifactCreator = { type: 'user', user_id: 'me' };
    const theirs: ArtifactCreator = { type: 'agent', agent_id: 'blippy' };
    const isSelf = (creator: ArtifactCreator) =>
        creator.type === 'user' && creator.user_id === 'me';

    expect([
        canDeleteArtifact({ creator: mine, isSelf, role: 'member' }),
        canDeleteArtifact({ creator: theirs, isSelf, role: 'member' }),
        canDeleteArtifact({ creator: theirs, isSelf, role: 'owner' }),
        canDeleteArtifact({ creator: theirs, isSelf, role: 'admin' }),
    ]).toEqual([true, false, true, true]);
});
