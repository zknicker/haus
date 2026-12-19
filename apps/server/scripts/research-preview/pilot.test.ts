import { test, expect } from 'bun:test';
import { startQueue, reviewPilot } from './pilot-delivery.ts';
import { journal, preview } from './preview.ts';

test('a day permits two private wakes, queues later leads, and rejects invented evidence', async () => {
    const db = journal(':memory:');
    startQueue(db);
    const binding = 'a'.repeat(64);
    async function check(id: string, citation = id) {
        const review = reviewPilot(
            db,
            async () => ({
                open: [],
                checkpoint: '',
                proposals: [
                    { to: 'tiny', timing: 'now', text: 'Pickup moved', sources: [citation] },
                ],
            }),
            binding,
            Date.now() + 3600000
        );
        return await preview(
            db,
            {
                binding,
                captain: { handle: 'tiny', role: 'assistant' },
                records: [{ id, revision: 'one', read: async () => ({ evidence: 'test' }) }],
                verify: async () => {},
            },
            review.ask,
            review.queue
        );
    }
    await expect(check('mail/a', 'mail/fake')).rejects.toThrow();
    for (const id of ['mail/a', 'mail/b', 'mail/c', 'mail/c']) {
        await check(id);
    }
    expect(db.query('select timing from batches order by rowid').values()).toEqual([
        ['now'],
        ['now'],
        ['next'],
    ]);
    db.close();
});
