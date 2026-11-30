import { expect, test } from 'bun:test';
import type { RepoListDevice } from '@haus/api';
import { repoRowProblem, repoWhereItLives } from './repo-row-model.ts';

const macbook: RepoListDevice = {
    computerId: 'cmp_1',
    computerName: 'Zach’s MacBook Pro',
    kind: 'linked',
    path: '/a',
    state: 'present',
};
const mini: RepoListDevice = {
    computerId: 'cmp_2',
    computerName: 'Zach’s Mac mini',
    kind: 'haus-clone',
    path: '/b',
    state: null,
};

test('a repo says which devices hold it, or that one is cloned when needed', () => {
    expect(repoWhereItLives({ devices: [] })).toBe('On no device yet · cloned when needed');
    expect(repoWhereItLives({ devices: [macbook, mini] })).toBe(
        'On Zach’s MacBook Pro, Zach’s Mac mini'
    );
    expect(repoWhereItLives({ devices: [{ ...mini, computerName: null }] })).toBe(
        'On Unnamed device'
    );
});

test('a row names only its own problem; Server-wide states are the banner’s', () => {
    expect(repoRowProblem({ devices: [macbook], githubAccess: { status: 'ready' } })).toBeNull();
    expect(
        repoRowProblem({ devices: [], githubAccess: { status: 'github-not-connected' } })
    ).toBeNull();
    expect(
        repoRowProblem({ devices: [], githubAccess: { status: 'github-unavailable' } })
    ).toBeNull();
    expect(
        repoRowProblem({
            devices: [],
            githubAccess: { installation: null, status: 'app-needs-access' },
        })
    ).toEqual({ label: 'No App access' });
    expect(
        repoRowProblem({
            devices: [macbook, { ...mini, state: 'missing' }],
            githubAccess: { status: 'ready' },
        })
    ).toEqual({ label: 'Folder missing' });
    expect(
        repoRowProblem({
            devices: [{ ...macbook, state: 'other-origin' }],
            githubAccess: { status: 'ready' },
        })
    ).toEqual({ label: 'Different origin' });
});
