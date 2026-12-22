import { expect, test } from 'bun:test';
import { addRepoPicker, addRepoRowLimit } from './add-repo-picker.ts';

const reachable = {
    repositories: ['acme/api', 'acme/site', 'acme/widgets'],
    status: 'ready',
} as const;

function pick(input: Partial<Parameters<typeof addRepoPicker>[0]> = {}) {
    return addRepoPicker({
        added: new Set(),
        error: null,
        query: '',
        reachable: { ...reachable, repositories: [...reachable.repositories] },
        ...input,
    });
}

function rows(input: Partial<Parameters<typeof addRepoPicker>[0]>) {
    const picker = pick(input);
    return picker.kind === 'results' ? picker.rows : [];
}

test('each row is named without its owner and says whether the Server has it', () => {
    expect(rows({ added: new Set(['acme/site']) })).toEqual([
        { isAdded: false, name: 'api', repository: 'acme/api' },
        { isAdded: true, name: 'site', repository: 'acme/site' },
        { isAdded: false, name: 'widgets', repository: 'acme/widgets' },
    ]);
});

test('typing searches names, and a typed slash searches the whole name', () => {
    const names = (query: string) => rows({ query }).map((row) => row.name);

    expect(names(' SI ')).toEqual(['site']);
    expect(names('acme')).toEqual([]);
    expect(names('acme/w')).toEqual(['widgets']);
    expect(pick({ query: 'nothing' })).toEqual({ kind: 'empty', query: 'nothing' });
});

test('a long list stops at a limit and says to search', () => {
    const repositories = Array.from({ length: addRepoRowLimit + 1 }, (_, at) => `acme/r${at}`);
    expect(pick({ reachable: { repositories, status: 'ready' } })).toMatchObject({
        truncated: true,
    });
    expect(rows({ reachable: { repositories, status: 'ready' } })).toHaveLength(addRepoRowLimit);
    expect(
        pick({ reachable: { repositories: repositories.slice(1), status: 'ready' } })
    ).toMatchObject({ truncated: false });
});

test('an unanswered read loads, a refused one says why, and the last answer outlives an error', () => {
    const error = { message: 'Offline' };

    expect(pick({ reachable: undefined })).toEqual({ kind: 'loading' });
    expect(pick({ error, reachable: undefined })).toEqual({ kind: 'error', message: 'Offline' });
    expect(pick({ error }).kind).toBe('results');
    expect(pick({ reachable: { status: 'no-installation' } })).toEqual({
        kind: 'blocked',
        reason: 'no-installation',
    });
});
