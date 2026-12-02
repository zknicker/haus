import { expect, test } from 'bun:test';
import { homePath, repoFolderIssue, reposFolderValue } from './computer-repos-model.ts';

test('the Repos folder reads as a chosen path from ~, or as the Haus default', () => {
    expect(reposFolderValue({ kind: 'chosen', path: '/Volumes/code' })).toBe('/Volumes/code');
    expect(reposFolderValue({ kind: 'chosen', path: '/Users/ada/code' })).toBe('~/code');
    expect(reposFolderValue({ kind: 'default', path: '/Users/ada/.haus/repos' })).toBe(
        'Haus default'
    );
    expect(reposFolderValue({ kind: 'default', path: null })).toBe('Haus default');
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
