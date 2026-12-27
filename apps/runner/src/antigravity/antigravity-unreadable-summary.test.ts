import { Database } from 'bun:sqlite';
import { afterEach, expect, test } from 'bun:test';
import { readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanups, drainCleanups } from '../runner-test-server.ts';
import { antigravityRig, ask, calls, inTurn, ran, says } from './antigravity-stand-in.ts';

afterEach(drainCleanups);

const broken = {
    'a locked file': (path: string) => {
        const holder = new Database(path, { create: true });
        holder.run('create table gen_metadata (idx integer, data blob)');
        holder.run('begin exclusive');
        cleanups.push(() => holder.close());
    },
    'a missing table': (path: string) => {
        const empty = new Database(path, { create: true });
        empty.run('create table other (idx integer)');
        empty.close();
    },
    'a row of another kind': (path: string) => {
        const changed = new Database(path, { create: true });
        changed.run('create table gen_metadata (idx integer, data)');
        changed.run('insert into gen_metadata values (1, 7)');
        changed.close();
    },
    'no database at all': (path: string) => writeFileSync(path, 'not a database '.repeat(500)),
};

function breakSession(dir: string, how: keyof typeof broken) {
    const sessions = join(dir, 'agt_1/antigravity/profile/antigravity-cli/conversations');
    const files = readdirSync(sessions);
    for (const file of files) {
        renameSync(join(sessions, file), join(sessions, `was-${file}`));
    }
    const session = files.find((file) => file.endsWith('.db'));
    broken[how](join(sessions, session ?? 'missing'));
}

for (const how of Object.keys(broken) as (keyof typeof broken)[]) {
    test(`a turn ends with its answer when the summary cannot be read: ${how}`, async () => {
        const rig = await antigravityRig({
            answer: inTurn(
                () => calls('bash', { command: 'first' }, 60_000),
                () => says('SUMMARY OF IT ALL', 60_500),
                () => {
                    breakSession(rig.dir, how);
                    return says('It all ran.', 2000);
                }
            ),
            settings: { compactAtTokens: 50_000 },
            tools: { bash: () => ran('ok') },
        });
        const events = await ask(await rig.open(), 'Run it.');
        expect(events).toContainEqual(expect.objectContaining({ text: 'It all ran.' }));
        expect(events.at(-1)?.type).toBe('turn-finish');
        expect(rig.logs.join('\n')).toContain('could not read what a Gemini summary kept');
    });

    test(`a command still runs when the summary cannot be read: ${how}`, async () => {
        const commands: unknown[] = [];
        const rig = await antigravityRig({
            answer: inTurn(
                () => calls('bash', { command: 'first' }, 60_000),
                () => says('SUMMARY OF IT ALL', 60_500),
                () => {
                    breakSession(rig.dir, how);
                    return calls('bash', { command: 'second' }, 2000);
                },
                () => says('Both ran.', 2100)
            ),
            settings: { compactAtTokens: 50_000 },
            tools: {
                bash: (_callId, { command }) => {
                    commands.push(command);
                    return ran('ok');
                },
            },
        });
        const events = await ask(await rig.open(), 'Run both.');
        expect(commands).toEqual(['first', 'second']);
        expect(events.at(-1)?.type).toBe('turn-finish');
        expect(rig.logs.join('\n')).toContain('could not read what a Gemini summary kept');
    });
}
