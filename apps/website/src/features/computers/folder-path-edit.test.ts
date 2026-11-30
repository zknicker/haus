import { expect, test } from 'bun:test';
import { closedFolderPathEdit, folderPathEdit, folderPathError } from './folder-path-edit.ts';

test('a path is edited, checked, saved, and the dialog closes', () => {
    const editing = folderPathEdit(closedFolderPathEdit, {
        path: '/Users/ada/repos',
        type: 'open',
    });
    expect(editing).toEqual({ invalid: null, kind: 'editing', path: '/Users/ada/repos' });
    const changed = folderPathEdit(editing, { path: ' /Volumes/code ', type: 'change' });
    const saving = folderPathEdit(changed, { type: 'submit' });
    expect(saving).toEqual({ choice: 'path', kind: 'saving', path: '/Volumes/code' });
    expect(folderPathEdit(saving, { type: 'close' })).toBe(saving);
    expect(folderPathEdit(saving, { path: '/other', type: 'change' })).toBe(saving);
    expect(folderPathEdit(saving, { type: 'saved' })).toEqual(closedFolderPathEdit);
});

test('a relative path stays in the dialog with the reason', () => {
    const editing = folderPathEdit(closedFolderPathEdit, { path: 'code/haus', type: 'open' });
    const invalid = folderPathEdit(editing, { type: 'submit' });
    expect(invalid.kind).toBe('editing');
    expect(folderPathError(invalid)).toBe('Enter the folder’s full path, starting with /.');
    expect(folderPathError(folderPathEdit(invalid, { path: '/code', type: 'change' }))).toBeNull();
});

test('a refusal keeps the path to fix or resubmit', () => {
    const saving = folderPathEdit(
        folderPathEdit(closedFolderPathEdit, { path: '/code/haus', type: 'open' }),
        { type: 'submit' }
    );
    const failed = folderPathEdit(saving, { message: 'Not writable.', type: 'failed' });
    expect(failed).toEqual({ kind: 'failed', message: 'Not writable.', path: '/code/haus' });
    expect(folderPathError(failed)).toBe('Not writable.');
    expect(folderPathEdit(failed, { type: 'submit' })).toEqual(saving);
    expect(folderPathEdit(failed, { type: 'close' })).toEqual(closedFolderPathEdit);
});

test('Use default saves without checking the typed path, and a refusal keeps it', () => {
    const editing = folderPathEdit(closedFolderPathEdit, { path: 'half typed', type: 'open' });
    const saving = folderPathEdit(editing, { type: 'use-default' });
    expect(saving).toEqual({ choice: 'default', kind: 'saving', path: 'half typed' });
    expect(folderPathEdit(saving, { type: 'submit' })).toBe(saving);
    expect(folderPathEdit(saving, { type: 'use-default' })).toBe(saving);
    const failed = folderPathEdit(saving, { message: 'Device is offline.', type: 'failed' });
    expect(failed).toEqual({ kind: 'failed', message: 'Device is offline.', path: 'half typed' });
    expect(folderPathEdit(failed, { type: 'use-default' })).toEqual(saving);
    expect(folderPathEdit(saving, { type: 'saved' })).toEqual(closedFolderPathEdit);
});

test('events that do not apply leave the state alone', () => {
    expect(folderPathEdit(closedFolderPathEdit, { type: 'submit' })).toBe(closedFolderPathEdit);
    expect(folderPathEdit(closedFolderPathEdit, { type: 'use-default' })).toBe(
        closedFolderPathEdit
    );
    expect(folderPathEdit(closedFolderPathEdit, { type: 'saved' })).toBe(closedFolderPathEdit);
    expect(folderPathEdit(closedFolderPathEdit, { message: 'x', type: 'failed' })).toBe(
        closedFolderPathEdit
    );
});
