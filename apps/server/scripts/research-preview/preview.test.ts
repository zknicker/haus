import { expect, test } from 'bun:test';
import { googleRecords } from './google.ts';
import { journal, preview, type Snapshot } from './preview.ts';
import { trial } from './windows.ts';

const quiet = { proposals: [], checkpoint: 'waiting', open: [] };
const record = { id: 'mail/abc', revision: 'one', read: async () => ({ evidence: 'signed' }) };
const source: Snapshot = {
    captain: { handle: 'tiny', role: 'assistant' },
    binding: 'personal',
    records: [record],
    verify: async () => {},
};
const note = { to: 'tiny', text: 'Renewal signed.', sources: ['mail/abc'] };

test('no changes or repeated observations cost nothing, new revisions include prior checkpoint', async () => {
    const db = journal(':memory:');
    const calls: unknown[] = [];
    const run = (records: Snapshot['records']) =>
        preview(db, { ...source, records }, async (packet) => {
            calls.push(packet);
            return quiet;
        });
    expect(await run([])).toBeNull();
    await run([record, record]);
    expect(await run([record])).toBeNull();
    await run([{ ...record, revision: 'two' }]);
    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ checkpoint: 'waiting' });
    db.close();
});

test('unverified output and failed reads cannot advance the journal or cross accounts', async () => {
    const db = journal(':memory:');
    for (const invalid of [
        { ...note, to: 'george' },
        { ...note, sources: ['unknown'] },
        { ...note, sources: [] },
    ]) {
        await expect(
            preview(db, source, async () => ({ ...quiet, proposals: [invalid] }))
        ).rejects.toThrow();
    }
    await expect(
        preview(db, source, async () => {
            throw new Error('network');
        })
    ).rejects.toThrow('network');
    let revoked = false;
    await expect(
        preview(
            db,
            {
                ...source,
                verify: async () => {
                    if (revoked) {
                        throw new Error('revoked');
                    }
                },
            },
            async () => {
                revoked = true;
                return quiet;
            }
        )
    ).rejects.toThrow('revoked');
    expect(db.query('select * from runs').all()).toHaveLength(0);
    expect(await preview(db, source, async () => quiet)).not.toBeNull();
    await expect(preview(db, { ...source, binding: 'new' }, async () => quiet)).rejects.toThrow(
        'changed'
    );
    db.close();
});

test('only requested attachments are opened and unusable text is never a citation', async () => {
    const db = journal(':memory:');
    const reads: string[] = [];
    const files = ['signed', 'unrelated'].map((id) => ({
        id,
        name: id,
        read: async () => {
            reads.push(id);
            return { text: 'signed' };
        },
    }));
    const input = {
        ...source,
        records: [{ ...record, read: async () => ({ evidence: 'see attached', files }) }],
    };
    const proposal = { ...note, sources: ['signed'] };
    const answer = { ...quiet, proposals: [proposal] };
    await expect(preview(db, input, async () => answer)).rejects.toThrow();
    await expect(
        preview(db, input, async () => ({ ...quiet, open: ['invented'] }))
    ).rejects.toThrow();
    expect(reads).toHaveLength(0);
    const result = await preview(db, input, async () =>
        reads.length ? answer : { ...quiet, open: ['signed'] }
    );
    expect(result?.proposals).toEqual([proposal]);
    expect(reads).toEqual(['signed']);
    db.close();
});

test('Google polling follows pages and wakes for a changed event, including cancellation', async () => {
    const db = journal(':memory:');
    const since = new Date('2026-12-17T00:00:00Z');
    const gmail = async (path: string, query?: Record<string, string>) => {
        if (path === 'messages') {
            expect(query?.q).toContain('-category:promotions');
            return query?.pageToken ? { messages: [{ id: 'abc' }] } : { nextPageToken: 'two' };
        }
        return {
            id: 'abc',
            internalDate: String(since.getTime()),
            payload: { mimeType: 'text/plain', body: { size: 2, data: 'SGk' } },
        };
    };
    const run = async (etag: string) => {
        const calendar = async () => ({
            items: [
                {
                    id: 'xyz',
                    etag,
                    status: etag === '1' ? 'confirmed' : 'cancelled',
                    updated: etag === '1' ? '2026-12-16T00:00:00Z' : '2026-12-17T02:00:00Z',
                },
            ],
        });
        const records = await googleRecords(gmail, calendar, since);
        return await preview(db, { ...source, records }, async (packet) => {
            expect(packet).toMatchObject({ changed: [etag === '1' ? 'mail/abc' : 'calendar/xyz'] });
            return quiet;
        });
    };
    await run('1');
    expect(await run('1')).toBeNull();
    expect(await run('2')).not.toBeNull();
    expect(await run('2')).toBeNull();
    db.close();
});

test('the day has twelve shared windows with no extra claims after a restart', () => {
    const db = journal(':memory:');
    const start = Date.now();
    const plan = trial(db, start);
    expect(plan.total).toBe(12);
    expect(plan.end - start).toBe(86400000);
    expect(plan.claim(1, start + 300000)).toBe(false);
    expect(plan.claim(1, plan.deadline(1))).toBe(true);
    expect(plan.claim(1, plan.deadline(1))).toBe(false);
    const resumed = trial(db, plan.deadline(5) + 100);
    expect(resumed.first).toBe(6);
    expect(resumed.claim(2, plan.deadline(5))).toBe(false);
    expect(resumed.claim(12, plan.end)).toBe(true);
    expect(resumed.claim(13, plan.end + 7200000)).toBe(false);
    expect(() => trial(db, plan.end)).toThrow();
    db.close();
});
