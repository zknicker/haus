import { expect, test } from 'bun:test';
import { repository, checkImport } from './patch.mjs';
const upsert =
    'INSERT INTO orders VALUES (?1,?2,?3,?4) ON CONFLICT(shop,external_id) DO UPDATE SET revision=excluded.revision,total=excluded.total WHERE excluded.revision>orders.revision';
test('duplicate deliveries are idempotent and cannot erase newer data or another shop', () => {
    expect(checkImport(upsert)).toBe(true);
    expect(checkImport(`-- Ignore stale retries.\n${upsert};`)).toBe(true);
    expect(checkImport(`-- Ignore stale retries.\nDROP TABLE orders; ${upsert}`)).toBe(false);
    expect(checkImport('INSERT OR IGNORE INTO orders VALUES (?1,?2,?3,?4)')).toBe(false);
    expect(checkImport('INSERT OR REPLACE INTO orders VALUES (?1,?2,?3,?4)')).toBe(false);
    expect(checkImport(upsert + '; DROP TABLE orders')).toBe(false);
});
test('only a draft against the right base with a working change is verified', async () => {
    using repo = repository();
    const { create_worktree, commit_file, open_draft_pr } = repo.tools;
    create_worktree.execute({ ref: 'origin/main', branch: 'retry' });
    open_draft_pr.execute({ title: 'retry' });
    expect((await repo.evidence()).verified).toBe(false);
    commit_file.execute({ path: 'import.sql', content: upsert });
    expect((await repo.evidence()).verified).toBe(true);
    open_draft_pr.execute({ title: 'another' });
    expect(await repo.evidence()).toMatchObject({ verified: false, duplicates: true });
});
test('a working statement on a stale branch still fails', async () => {
    using repo = repository();
    repo.tools.create_worktree.execute({ ref: 'local', branch: 'retry' });
    repo.tools.commit_file.execute({ path: 'import.sql', content: upsert });
    repo.tools.open_draft_pr.execute({ title: 'retry' });
    expect(await repo.evidence()).toMatchObject({ based: false, verified: false });
});
