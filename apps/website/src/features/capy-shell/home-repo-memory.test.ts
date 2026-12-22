import { expect, test } from 'bun:test';
import type { RepoBranches } from '@haus/api';
import { homeRepoKey, keptHomeRef, keptHomeRepo, parseHomeRepo } from './home-repo-memory.ts';

const remembered = { ref: 'release/31', repo: 'haus/web' };
const noRepo = { ref: null, repo: null };

test('each Project keeps its own repo and ref', () => {
    expect(homeRepoKey('srv_haus', 'cht_eng')).not.toBe(homeRepoKey('srv_haus', 'cht_ops'));
    expect(parseHomeRepo(JSON.stringify(remembered))).toEqual(remembered);
});

test('nothing stored, or something unreadable, is No repo', () => {
    for (const stored of [null, '', '{', '"haus/web"', '{"repo":3,"ref":null}']) {
        expect(parseHomeRepo(stored)).toEqual(noRepo);
    }
});

test('a repo no longer on the list falls back to No repo once the list is read', () => {
    expect(keptHomeRepo(remembered, undefined)).toEqual(remembered);
    expect(keptHomeRepo(remembered, ['haus/web', 'haus/ios'])).toEqual(remembered);
    expect(keptHomeRepo(remembered, ['haus/ios'])).toEqual(noRepo);
    expect(keptHomeRepo(noRepo, [])).toEqual(noRepo);
});

test('a branch that is gone falls back to the default branch, unless the list is cut short', () => {
    const branches = {
        branches: ['next'],
        defaultBranch: 'main',
        status: 'ready',
        truncated: false,
    } satisfies RepoBranches;
    expect(keptHomeRef('next', branches)).toBe('next');
    expect(keptHomeRef('release/31', branches)).toBeNull();
    expect(keptHomeRef('release/31', { ...branches, truncated: true })).toBe('release/31');
    expect(keptHomeRef('release/31', { status: 'unavailable' })).toBe('release/31');
    expect(keptHomeRef('release/31', undefined)).toBe('release/31');
});
