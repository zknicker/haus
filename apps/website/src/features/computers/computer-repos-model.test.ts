import { expect, test } from 'bun:test';
import {
    repoFolderDescription,
    repoFolderIssue,
    reposFolderDescription,
} from './computer-repos-model.ts';

test('the Repos folder names a chosen path, or the default and its path once reported', () => {
    expect(reposFolderDescription({ kind: 'chosen', path: '/Volumes/code' })).toBe('/Volumes/code');
    expect(reposFolderDescription({ kind: 'default', path: '/Users/ada/.haus/repos' })).toBe(
        'Default · /Users/ada/.haus/repos'
    );
    expect(reposFolderDescription({ kind: 'default', path: null })).toBe('Default');
});

test('a folder reads its kind and path, and only a problem state earns a chip', () => {
    expect(repoFolderDescription({ kind: 'linked', path: '/code/haus' })).toBe(
        'Linked · /code/haus'
    );
    expect(repoFolderDescription({ kind: 'haus-clone', path: '/repos/haus' })).toBe(
        'Haus clone · /repos/haus'
    );
    expect(repoFolderIssue(null)).toBeNull();
    expect(repoFolderIssue('present')).toBeNull();
    expect(repoFolderIssue('missing')).toBe('Folder missing');
    expect(repoFolderIssue('other-origin')).toBe('Different origin');
});
