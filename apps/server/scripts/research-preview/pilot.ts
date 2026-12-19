import { mkdirSync, readFileSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { connectHausDatabase, type HausDatabase } from '../../src/postgres/connection.ts';
import { triggersTable as triggers } from '../../src/postgres/schema.ts';
import { privateAnchor } from '../../src/triggers/background-insight.ts';
import { createTriggerRow, setTriggerStatusRow } from '../../src/triggers/trigger-writes.ts';
import { snapshot } from './google.ts';
import { opus } from './opus.ts';
import { destination, flush, reviewPilot, startQueue } from './pilot-delivery.ts';
import { recentWork } from './pilot-work.ts';
import { journal, preview } from './preview.ts';

process.umask(0o077);
const [action, serverId, agentId, directory] = process.argv.slice(2);
const url = process.env.HAUS_DATABASE_URL;
if (
    !(
        url &&
        serverId &&
        agentId &&
        directory &&
        isAbsolute(directory) &&
        ['check', 'start', 'tick', 'stop'].includes(action)
    )
) {
    throw new Error('Expected check/start/tick/stop, Server, Captain and private path.');
}
mkdirSync(directory, { recursive: true, mode: 0o700 });
const stat = statSync(directory);
if (stat.uid !== process.getuid?.() || (stat.mode & 0o077) !== 0) {
    throw new Error('Unsafe directory.');
}
const path = directory + '/pilot.json';
const scope = { serverId, agentId };
const db = journal(directory + '/pilot.sqlite');
const config = destination.extend({
    serverId: z.literal(serverId),
    agentId: z.literal(agentId),
    start: z.number(),
});
const period = 7200000;
const origin = 'http://127.0.0.1:18791';
const clock = { now: () => new Date() };
let stage = 'startup';
let windowIndex = 0;
try {
    startQueue(db);
    db.run('create table if not exists attempts (slot integer primary key, at integer)');
    await run(url);
} catch (error) {
    console.error(
        JSON.stringify({
            at: new Date(),
            windowIndex,
            stage,
            kind: error instanceof Error ? error.name : 'unknown',
            code:
                error instanceof Error && typeof error.cause === 'number' ? error.cause : undefined,
        })
    );
    process.exitCode = 1;
} finally {
    db.close();
}

async function run(databaseUrl: string) {
    const target = existsSync(path) ? config.parse(JSON.parse(readFileSync(path, 'utf8'))) : null;
    const start = target?.start ?? Date.now();
    const end = start + 84 * period;
    if (action === 'tick' && Date.now() < end && !claim(start)) {
        return;
    }
    const connection = await connectHausDatabase(databaseUrl);
    const haus = connection.db;
    try {
        if (!(await active(haus, target, end))) {
            return;
        }
        stage = 'Google snapshot';
        const source = await snapshot(haus, scope, new Date(start));
        stage = 'private audience';
        const chatId = await privateAnchor(haus, scope, source.operator);
        if (
            !chatId ||
            source.captain.handle !== 'tiny' ||
            (target && target.binding !== source.binding)
        ) {
            throw new Error('Scope mismatch');
        }
        const verify = async () => {
            await source.verify();
            if (
                Date.now() >= end ||
                (await privateAnchor(haus, scope, source.operator)) !== chatId
            ) {
                throw new Error('Audience changed');
            }
        };
        await verify();
        if (action === 'check') {
            stage = 'Opus readiness';
            await checkOpus(haus);
            console.log(
                JSON.stringify({ ready: true, handle: source.captain.handle, at: new Date() })
            );
            return;
        }
        if (action === 'start') {
            if (target) {
                throw new Error('Already initialized');
            }
            await provision(haus, source.operator, source.binding, chatId, start, end);
            return;
        }
        if (!target) {
            return;
        }
        stage = 'retry';
        await flush(db, target, verify);
        stage = 'work';
        const work = await recentWork(haus, scope, chatId);
        const research = opus(haus, scope, directory);
        let calls = 0;
        const review = reviewPilot(
            db,
            async (packet) => {
                stage = 'research ' + ++calls;
                const result = await research(packet);
                stage = 'validate';
                return result;
            },
            source.binding,
            end
        );
        stage = 'read';
        const result = await preview(db, { ...source, work, verify }, review.ask, review.queue);
        stage = 'delivery';
        await flush(db, target, verify);
        console.log(
            JSON.stringify({
                at: new Date(),
                windowIndex,
                calls,
                notes: result?.proposals.length ?? 0,
                backlog: result?.backlog ?? 0,
            })
        );
    } finally {
        await connection.close();
    }
}

async function active(haus: HausDatabase, target: z.infer<typeof config> | null, end: number) {
    if (action === 'tick' || action === 'stop') {
        if (!target) {
            throw new Error('Not initialized');
        }
        const [row] = await haus
            .select()
            .from(triggers)
            .where(
                and(
                    eq(triggers.id, target.id),
                    eq(triggers.ownerAgentId, agentId),
                    eq(triggers.serverId, serverId),
                    isNull(triggers.deletedAt)
                )
            );
        if (!row || row.status !== 'armed') {
            return false;
        }
        if (action === 'stop' || Date.now() >= end) {
            await setTriggerStatusRow(
                haus,
                { origin, serverId, triggerId: target.id, status: 'disabled' },
                async () => true,
                clock
            );
            console.log(JSON.stringify({ stopped: new Date() }));
            return false;
        }
    }

    return true;
}

function claim(start: number) {
    windowIndex = Math.floor((Date.now() - start) / period) + 1;
    return (
        db.run('insert or ignore into attempts values(?,?)', [windowIndex, Date.now()]).changes ===
        1
    );
}

async function provision(
    haus: HausDatabase,
    operator: string,
    binding: string,
    chatId: string,
    start: number,
    end: number
) {
    stage = 'provision';
    const created = await createTriggerRow(
        haus,
        {
            backgroundInsight: true,
            createdByUserId: operator,
            ownerAgentId: agentId,
            serverId,
            kind: 'webhook',
            title: 'Background insight',
            instruction: null,
            origin,
        },
        async (tx) => {
            if ((await privateAnchor(tx, scope, operator)) !== chatId) {
                throw new Error('Audience changed');
            }
            return { chatId, messageId: null };
        },
        clock
    );
    writeFileSync(
        path,
        JSON.stringify({
            ...scope,
            start,
            id: created.trigger.id,
            secret: created.secret,
            binding,
        }),
        { flag: 'wx', mode: 0o600 }
    );
    console.log(JSON.stringify({ started: new Date(start), ends: new Date(end) }));
}

async function checkOpus(haus: HausDatabase) {
    const sample = await opus(
        haus,
        scope,
        directory
    )({
        captain: { handle: 'demo', role: 'assistant' },
        changed: [],
        records: {},
        checkpoint: '',
        final: true,
    });
    if (sample.open.length || sample.proposals.length) {
        throw new Error('Unexpected quiet result');
    }
}
