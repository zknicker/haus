import { expect, test } from 'bun:test';
import { homePath, repoFolderIssue, reposFolderDescription } from './computer-repos-model.ts';

test('the Repos folder names a chosen path, or the default and its path once reported', () => {
    expect(reposFolderDescription({ kind: 'chosen', path: '/Volumes/code' })).toBe('/Volumes/code');
    expect(reposFolderDescription({ kind: 'default', path: '/Users/ada/.haus/repos' })).toBe(
        'Default · ~/.haus/repos'
    );
    expect(reposFolderDescription({ kind: 'default', path: null })).toBe('Default');
});

test('a path in a home folder reads from ~', () => {
    expect(homePath('/Users/ada/code/haus')).toBe('~/code/haus');
    expect(homePath('/home/ada')).toBe('~');
    expect(homePath('/Users/ada')).toBe('~');
    expect(homePath('/Volumes/code/haus')).toBe('/Volumes/code/haus');
    expect(homePath('/Users')).toBe('/Users');
});

test('only a missing folder earns a chip', () => {
    expect(repoFolderIssue(null)).toBeNull();
    expect(repoFolderIssue('present')).toBeNull();
    expect(repoFolderIssue('other-origin')).toBeNull();
    expect(repoFolderIssue('missing')).toBe('Missing');
});
