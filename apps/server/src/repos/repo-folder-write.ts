import type { RepoCheckoutFound, RepoLinkOutcome } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { repoFoldersTable, reposTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { isRepoOnServer, readRepoFolder } from './repo-folder-read.ts';

type Writer = Pick<HausDatabase, 'delete' | 'insert' | 'select' | 'update'>;

interface Device {
    computerId: string;
    name: string;
    serverId: string;
}

export async function upsertRepo(
    db: Pick<HausDatabase, 'insert'>,
    input: { repository: string; serverId: string }
) {
    const added = await db
        .insert(reposTable)
        .values({ repository: input.repository.toLowerCase(), serverId: input.serverId })
        .onConflictDoNothing()
        .returning({ repository: reposTable.repository });
    return added.length > 0;
}

export async function linkRepoFolder(
    db: HausDatabase,
    device: Device & { canManageRepos: boolean; userId: string },
    checkout: RepoCheckoutFound
) {
    const repository = checkout.repository.toLowerCase();
    const { path } = checkout;
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, device.serverId);
        const existing = await readRepoFolder(tx, { ...device, repository });
        if (existing?.path === path) {
            return { path, repository, status: 'unchanged' } satisfies RepoLinkOutcome;
        }
        if (existing) {
            const what = existing.addedByUserId === null ? "Haus's own clone" : 'a linked folder';
            return refused(
                path,
                'conflict',
                `${device.name} already has ${what} for ${repository} at ${existing.path}. Remove it first.`
            );
        }
        const taken = await repoAtPath(tx, device, path);
        if (taken) {
            return refused(
                path,
                'conflict',
                `${path} is already ${device.name}'s folder for ${taken}.`
            );
        }
        const onServer = await isRepoOnServer(tx, { repository, serverId: device.serverId });
        if (!(onServer || device.canManageRepos)) {
            return refused(
                path,
                'not-on-server',
                `${repository} is not one of this Server's repos. Ask an Owner or Admin to add it under Haus → Repositories, then link the folder.`
            );
        }
        const addedToServer =
            !onServer && (await upsertRepo(tx, { repository, serverId: device.serverId }));
        await tx.insert(repoFoldersTable).values({
            addedByUserId: device.userId,
            computerId: device.computerId,
            path,
            repository,
            serverId: device.serverId,
        });
        return { addedToServer, path, repository, status: 'linked' } satisfies RepoLinkOutcome;
    });
}

export async function recordHausClone(
    db: HausDatabase,
    device: Pick<Device, 'computerId' | 'serverId'>,
    clone: RepoCheckoutFound
) {
    const repository = clone.repository.toLowerCase();
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, device.serverId);
        if (!(await isRepoOnServer(tx, { repository, serverId: device.serverId }))) {
            return false;
        }
        const inserted = await tx
            .insert(repoFoldersTable)
            .values({
                addedByUserId: null,
                computerId: device.computerId,
                path: clone.path,
                repository,
                serverId: device.serverId,
            })
            .onConflictDoNothing()
            .returning({ path: repoFoldersTable.path });
        return inserted.length > 0;
    });
}

export async function repointRepoFolder(
    db: Writer,
    device: Pick<Device, 'computerId' | 'serverId'>,
    input: { path: string; repository: string }
) {
    await db
        .update(repoFoldersTable)
        .set({ path: input.path })
        .where(
            and(
                eq(repoFoldersTable.serverId, device.serverId),
                eq(repoFoldersTable.computerId, device.computerId),
                eq(repoFoldersTable.repository, input.repository.toLowerCase())
            )
        );
}

export async function repoAtPath(
    db: Pick<HausDatabase, 'select'>,
    device: Pick<Device, 'computerId' | 'serverId'>,
    path: string
) {
    const [taken] = await db
        .select({ repository: repoFoldersTable.repository })
        .from(repoFoldersTable)
        .where(
            and(
                eq(repoFoldersTable.serverId, device.serverId),
                eq(repoFoldersTable.computerId, device.computerId),
                eq(repoFoldersTable.path, path)
            )
        )
        .limit(1);
    return taken?.repository ?? null;
}

export async function deleteRepoFolder(
    db: Pick<HausDatabase, 'delete'>,
    input: { computerId: string; repository: string; serverId: string }
) {
    const deleted = await db
        .delete(repoFoldersTable)
        .where(
            and(
                eq(repoFoldersTable.serverId, input.serverId),
                eq(repoFoldersTable.computerId, input.computerId),
                eq(repoFoldersTable.repository, input.repository.toLowerCase())
            )
        )
        .returning({ path: repoFoldersTable.path });
    return deleted.length > 0;
}

function refused(path: string, reason: 'conflict' | 'not-on-server', message: string) {
    return { message, path, reason, status: 'refused' } satisfies RepoLinkOutcome;
}
