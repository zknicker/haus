import { expect, test } from 'bun:test';
import type { RepoReachable } from '@haus/api';
import { type AddRepoStep, addRepoPicker, addRepoStep } from './add-repo-picker.ts';

const reachable: RepoReachable = {
    repos: [
        { onServer: true, private: false, repository: 'acme/site' },
        { onServer: false, private: true, repository: 'acme/widgets' },
    ],
    status: 'ready',
    truncated: false,
};
const picking: AddRepoStep = { kind: 'picking' };

function picker(input: Partial<Parameters<typeof addRepoPicker>[0]>) {
    return addRepoPicker({
        error: null,
        isPlaceholderData: false,
        query: '',
        reachable: undefined,
        step: picking,
        ...input,
    });
}

test('adding moves one repo through adding to added or failed', () => {
    const adding = addRepoStep(picking, { repository: 'acme/widgets', type: 'add' });
    expect(adding).toEqual({ kind: 'adding', repository: 'acme/widgets' });
    expect(addRepoStep(adding, { repository: 'acme/other', type: 'add' })).toBe(adding);
    expect(addRepoStep(adding, { type: 'succeeded' })).toEqual({
        kind: 'added',
        repository: 'acme/widgets',
    });
    const failed = addRepoStep(adding, { message: 'No access', type: 'failed' });
    expect(failed).toEqual({ kind: 'failed', message: 'No access', repository: 'acme/widgets' });
    expect(addRepoStep(failed, { type: 'succeeded' })).toBe(failed);
    expect(addRepoStep(failed, { repository: 'acme/widgets', type: 'add' })).toEqual(adding);
});

test('the picker is blank before its first answer, then lists results marked by state', () => {
    expect(picker({})).toEqual({ kind: 'idle' });
    expect(picker({ reachable })).toEqual({
        kind: 'results',
        rows: [
            { message: null, private: false, repository: 'acme/site', status: 'on-server' },
            { message: null, private: true, repository: 'acme/widgets', status: 'addable' },
        ],
        truncated: false,
    });
    const failed = picker({
        reachable,
        step: { kind: 'failed', message: 'No access', repository: 'acme/widgets' },
    });
    expect(failed.kind === 'results' ? failed.rows[1] : null).toEqual({
        message: 'No access',
        private: true,
        repository: 'acme/widgets',
        status: 'failed',
    });
    const added = picker({ reachable, step: { kind: 'added', repository: 'acme/widgets' } });
    expect(added.kind === 'results' ? added.rows[1]?.status : null).toBe('added');
});

test('a new query keeps the last rows while it searches, and an empty answer names the query', () => {
    expect(picker({ isPlaceholderData: true, query: 'wid', reachable }).kind).toBe('searching');
    expect(
        picker({ query: ' nope ', reachable: { repos: [], status: 'ready', truncated: false } })
    ).toEqual({ kind: 'empty', query: 'nope' });
});

test('GitHub states block the picker, and a failed read is an error', () => {
    expect(picker({ reachable: { status: 'no-installation' } })).toEqual({
        kind: 'blocked',
        reason: 'no-installation',
    });
    expect(picker({ error: { message: 'Forbidden' } })).toEqual({
        kind: 'error',
        message: 'Forbidden',
    });
});
