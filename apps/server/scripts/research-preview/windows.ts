import type { Database } from 'bun:sqlite';

const period = 2 * 60 * 60 * 1000;
const total = 12;

export function trial(db: Database, now: number) {
    db.run(
        'create table if not exists trial (id integer primary key, start integer, last integer)'
    );
    db.run('insert or ignore into trial values (1,?,0)', [now]);
    const row = db
        .query<{ start: number; last: number }, []>('select start,last from trial where id=1')
        .get();
    if (!row) {
        throw new Error('Missing trial start.');
    }
    const { start } = row;
    const end = start + period * total;
    if (now >= end || row.last === total) {
        throw new Error('Preview has ended.');
    }
    return {
        start,
        end,
        first: Math.max(row.last + 1, Math.floor((now - start) / period) + 1),
        total,
        deadline: (index: number) => start + index * period,
        claim: (index: number, time: number) => {
            if (
                index < 1 ||
                index > total ||
                time < start + index * period ||
                time >= start + (index + 1) * period
            ) {
                return false;
            }
            return (
                db.run('update trial set last=? where id=1 and last<?', [index, index]).changes ===
                1
            );
        },
    };
}
