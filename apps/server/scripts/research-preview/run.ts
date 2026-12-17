import { mkdirSync, statSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { parseArgs } from 'node:util';
import { connectHausDatabase } from '../../src/postgres/connection.ts';
import { astra } from './astra.ts';
import { snapshot } from './google.ts';
import { journal, preview } from './preview.ts';
import { trial } from './windows.ts';

const { values } = parseArgs({
    options: {
        server: { type: 'string' },
        captain: { type: 'string' },
        directory: { type: 'string' },
        watch: { type: 'boolean' },
    },
});
const { server, captain, directory } = values;
const url = process.env.HAUS_DATABASE_URL;
if (!(server && captain && directory && isAbsolute(directory) && url)) {
    throw new Error(
        'Provide HAUS_DATABASE_URL, --server ID, --captain ID and --directory /absolute/private/path.'
    );
}
process.umask(0o077);
mkdirSync(directory, { recursive: true, mode: 0o700 });
const stats = statSync(directory);
if (stats.uid !== process.getuid?.() || (stats.mode & 0o077) !== 0) {
    throw new Error('Use a private directory owned by the current operator.');
}
const db = journal(directory + '/preview.sqlite');
const connection = await connectHausDatabase(url);
try {
    const plan = trial(db, Date.now());
    const scope = { agentId: captain, serverId: server };
    const since = new Date(plan.start);
    const initial = await snapshot(connection.db, scope, since);
    await preview(db, { ...initial, records: [] }, async () => {
        throw new Error('No research at startup.');
    });
    console.log(
        JSON.stringify({
            ready: true,
            at: new Date(),
            next: new Date(plan.deadline(plan.first)),
            end: new Date(plan.end),
        })
    );
    const research = astra(directory);
    for (let i = plan.first; values.watch && i <= plan.total; i++) {
        await Bun.sleep(Math.max(0, plan.deadline(i) - Date.now()));
        if (!plan.claim(i, Date.now())) {
            continue;
        }
        try {
            const source = await snapshot(connection.db, scope, since);
            const result = await preview(db, source, research);
            console.log(
                JSON.stringify({
                    at: new Date(),
                    window: i,
                    proposals: result?.proposals.length ?? 0,
                    changed: !!result,
                    opened: result?.opened ?? 0,
                })
            );
        } catch (cause) {
            console.error(
                JSON.stringify({
                    at: new Date(),
                    window: i,
                    failed: true,
                    kind: cause instanceof Error ? cause.name : 'unknown',
                })
            );
            if (i === plan.total) {
                throw new Error('Final preview failed.');
            }
        }
    }
} finally {
    db.close();
    await connection.close();
}
