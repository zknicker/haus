const breakpoint = '--> statement-breakpoint';

export const rehearsalPsqlArgs = [
    '--no-psqlrc',
    '--quiet',
    '-v',
    'ON_ERROR_STOP=1',
    '-v',
    'VERBOSITY=verbose',
];

export function pendingMigrationTags(journal, latestAppliedMillis) {
    return journal.entries
        .filter((entry) => entry.when > latestAppliedMillis)
        .map((entry) => entry.tag);
}

export function migrationRehearsalScript(migrations) {
    const lines = ['BEGIN;'];
    for (const { tag, sql } of migrations) {
        if (!/^[0-9]{4}_[a-z0-9_-]+$/u.test(tag)) {
            throw new Error(`unexpected migration tag ${JSON.stringify(tag)}`);
        }
        lines.push(
            `DO $rehearsal$ BEGIN RAISE NOTICE 'rehearsal: applying ${tag}'; END $rehearsal$;`
        );
        for (const statement of sql.split(breakpoint)) {
            if (statement.trim()) {
                lines.push(terminated(statement.trim()));
            }
        }
    }
    lines.push(
        "DO $rehearsal$ BEGIN RAISE NOTICE 'rehearsal: checking every deferred constraint'; END $rehearsal$;",
        'SET CONSTRAINTS ALL IMMEDIATE;',
        'ROLLBACK;',
        ''
    );
    return lines.join('\n');
}

function terminated(statement) {
    return statement.endsWith(';') ? statement : `${statement}\n;`;
}

// The postgres image declares a VOLUME for its data directory. Without a mount over it, every
// rehearsal container gets an anonymous volume holding a full production copy, and
// `docker rm --force` without `--volumes` leaves it behind (99 of them filled the Mac mini on
// 2026-12-05). The data directory therefore lives on tmpfs, so no volume is ever created.
export const rehearsalDataDirectory = '/var/lib/postgresql/data';
export const rehearsalTmpfsSize = '4g';
export const rehearsalLabel = 'haus.migration-rehearsal=1';

export function rehearsalRunCommand(container, image) {
    return [
        'docker run --detach --rm --network none',
        `--name ${container}`,
        `--label ${rehearsalLabel}`,
        `--mount type=tmpfs,destination=${rehearsalDataDirectory},tmpfs-size=${rehearsalTmpfsSize}`,
        '--env POSTGRES_HOST_AUTH_METHOD=trust',
        image,
    ].join(' ');
}

// Removes the container with its volumes, then proves nothing survived: the command exits
// non-zero if the container or any volume it had mounted still exists.
export function rehearsalCleanupCommand(container) {
    const volumeNames = `{{range .Mounts}}{{if eq .Type "volume"}}{{.Name}} {{end}}{{end}}`;
    return [
        `volumes=$(docker inspect --format '${volumeNames}' ${container} 2>/dev/null || true)`,
        `docker rm --force --volumes ${container} >/dev/null 2>&1 || true`,
        `if docker inspect ${container} >/dev/null 2>&1; then echo "container ${container} still exists" >&2; exit 1; fi`,
        `for volume in $volumes; do if docker volume inspect "$volume" >/dev/null 2>&1; then docker volume rm --force "$volume" >/dev/null 2>&1 || true; if docker volume inspect "$volume" >/dev/null 2>&1; then echo "volume $volume survived" >&2; exit 1; fi; fi; done`,
    ].join('; ');
}
