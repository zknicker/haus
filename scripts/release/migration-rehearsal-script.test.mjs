import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
    migrationRehearsalScript,
    pendingMigrationTags,
    rehearsalCleanupCommand,
    rehearsalDataDirectory,
    rehearsalRunCommand,
} from './migration-rehearsal-script.mjs';

test('pending migrations are the journal entries newer than the newest applied one', () => {
    const journal = {
        entries: [
            { tag: '0128_threads-are-gone', when: 100 },
            { tag: '0129_drive', when: 200 },
            { tag: '0130_channels-are-projects', when: 300 },
        ],
    };
    assert.deepEqual(pendingMigrationTags(journal, 100), [
        '0129_drive',
        '0130_channels-are-projects',
    ]);
    assert.deepEqual(pendingMigrationTags(journal, 300), []);
});

test('the rehearsal applies every pending statement in one transaction, checks, and rolls back', () => {
    assert.equal(
        migrationRehearsalScript([
            {
                tag: '0135_workers',
                sql: 'SET CONSTRAINTS ALL IMMEDIATE;--> statement-breakpoint\nCREATE TABLE "w" ("id" text);--> statement-breakpoint\nSET CONSTRAINTS ALL DEFERRED;\n',
            },
            { tag: '0142_all-is-a-chat', sql: 'DO $$ BEGIN PERFORM 1; END $$' },
        ]),
        [
            'BEGIN;',
            "DO $rehearsal$ BEGIN RAISE NOTICE 'rehearsal: applying 0135_workers'; END $rehearsal$;",
            'SET CONSTRAINTS ALL IMMEDIATE;',
            'CREATE TABLE "w" ("id" text);',
            'SET CONSTRAINTS ALL DEFERRED;',
            "DO $rehearsal$ BEGIN RAISE NOTICE 'rehearsal: applying 0142_all-is-a-chat'; END $rehearsal$;",
            'DO $$ BEGIN PERFORM 1; END $$\n;',
            "DO $rehearsal$ BEGIN RAISE NOTICE 'rehearsal: checking every deferred constraint'; END $rehearsal$;",
            'SET CONSTRAINTS ALL IMMEDIATE;',
            'ROLLBACK;',
            '',
        ].join('\n')
    );
});

test('a tag that could break out of the notice is refused', () => {
    assert.throws(
        () => migrationRehearsalScript([{ tag: "0001_x'; DROP", sql: 'SELECT 1;' }]),
        /unexpected migration tag/u
    );
});

test('the rehearsal database lives on tmpfs, so the image VOLUME never gets an anonymous volume', () => {
    const command = rehearsalRunCommand('haus-migration-rehearsal-1', 'postgres:16.14-alpine');
    assert.match(command, /--rm /u);
    assert.ok(
        command.includes(`--mount type=tmpfs,destination=${rehearsalDataDirectory},`),
        command
    );
    assert.doesNotMatch(command, /--volume|(^| )-v /u);
});

// A stand-in `docker` that keeps containers and volumes as files, so the cleanup command runs for
// real. `rm` without `--volumes` keeps the volumes, as Docker does when it races `--rm`.
const fakeDocker = `#!/bin/bash
state="$FAKE_DOCKER_STATE"
case "$1 $2" in
    "volume inspect") test -e "$state/volumes/$3" ;;
    "volume rm") [ -e "$state/stuck" ] && exit 1; rm -f "$state/volumes/$4" ;;
    "inspect --format") [ -e "$state/containers/$4" ] && cat "$state/containers/$4" ;;
    "inspect "*) test -e "$state/containers/$2" ;;
    "rm --force")
        shift 2; volumes=no
        [ "$1" = --volumes ] && { volumes=yes; shift; }
        [ -e "$state/containers/$1" ] || exit 1
        if [ $volumes = yes ] && [ ! -e "$state/ignore-volumes-flag" ]; then
            for v in $(cat "$state/containers/$1"); do rm -f "$state/volumes/$v"; done
        fi
        rm -f "$state/containers/$1" ;;
    *) echo "unexpected docker $*" >&2; exit 2 ;;
esac
`;

function fakeDockerHost({ volumes, flags = [] }) {
    const root = mkdtempSync(join(tmpdir(), 'rehearsal-cleanup-'));
    const state = join(root, 'state');
    mkdirSync(join(root, 'bin'));
    mkdirSync(join(state, 'containers'), { recursive: true });
    mkdirSync(join(state, 'volumes'));
    writeFileSync(join(root, 'bin', 'docker'), fakeDocker);
    chmodSync(join(root, 'bin', 'docker'), 0o755);
    writeFileSync(join(state, 'containers', 'rehearsal'), volumes.map((v) => `${v} `).join(''));
    for (const volume of volumes) {
        writeFileSync(join(state, 'volumes', volume), '');
    }
    for (const flag of flags) {
        writeFileSync(join(state, flag), '');
    }
    const run = () =>
        spawnSync('bash', ['-c', `set -u; ${rehearsalCleanupCommand('rehearsal')}`], {
            encoding: 'utf8',
            env: { PATH: `${join(root, 'bin')}:/usr/bin:/bin`, FAKE_DOCKER_STATE: state },
        });
    const left = () => ({
        containers: readdirSync(join(state, 'containers')),
        volumes: readdirSync(join(state, 'volumes')),
    });
    return { run, left };
}

test('cleanup removes the container and every volume it mounted', () => {
    const host = fakeDockerHost({ volumes: ['0123abcd'] });
    const result = host.run();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(host.left(), { containers: [], volumes: [] });
});

test('cleanup removes a volume that docker rm --volumes left behind', () => {
    const host = fakeDockerHost({ volumes: ['0123abcd'], flags: ['ignore-volumes-flag'] });
    const result = host.run();
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(host.left(), { containers: [], volumes: [] });
});

test('cleanup fails loudly when a volume survives', () => {
    const host = fakeDockerHost({ volumes: ['0123abcd'], flags: ['ignore-volumes-flag', 'stuck'] });
    const result = host.run();
    assert.equal(result.status, 1);
    assert.match(result.stderr, /volume 0123abcd survived/u);
    assert.deepEqual(host.left().volumes, ['0123abcd']);
});

test('cleanup succeeds when the container is already gone', () => {
    const host = fakeDockerHost({ volumes: [] });
    host.run();
    const result = host.run();
    assert.equal(result.status, 0, result.stderr);
});
