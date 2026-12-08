import type { SQL } from 'bun';

export async function whileServerRowIsHeld(
    sql: SQL,
    serverId: string,
    run: (queued: (waiting: number) => Promise<void>) => Promise<void>
) {
    const holding = Promise.withResolvers<void>();
    const release = Promise.withResolvers<void>();
    const held = sql.begin(async (tx: SQL) => {
        await tx`select id from servers where id = ${serverId} for update`;
        holding.resolve();
        await release.promise;
    });
    await holding.promise;
    try {
        await run((waiting) => lockWaiters(sql, waiting));
    } finally {
        release.resolve();
        await held;
    }
}

export async function lockWaiters(sql: SQL, waiting: number) {
    for (;;) {
        const [row] = await sql`
            select count(*)::int as waiting from pg_stat_activity
            where datname = current_database() and wait_event_type = 'Lock'
        `;
        if (row.waiting >= waiting) {
            return;
        }
    }
}
