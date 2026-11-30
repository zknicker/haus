import { and, eq } from 'drizzle-orm';
import { isComputerSteward } from '../computers/computer-steward.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import {
    requireServerMembership,
    ServerAccessDeniedError,
    ServerNotFoundError,
} from '../servers/server-access.ts';
import { RepoFolderRefusalError } from './repo-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function readRepoFolderAccess(
    db: Reader,
    userId: string | null,
    input: { computerId: string; serverId: string }
) {
    const server = await requireRepoMember(db, userId, input.serverId);
    const [computer] = await db
        .select({
            attachedByUserId: computersTable.attachedByUserId,
            inventory: computersTable.reportedInventory,
            reposFolder: computersTable.reposFolder,
        })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, input.serverId),
                eq(computersTable.id, input.computerId)
            )
        )
        .limit(1);
    if (!computer) {
        throw new RepoFolderRefusalError(
            'missing',
            'That Computer is not attached to this Server.'
        );
    }
    return {
        canEdit: userId !== null && computer.attachedByUserId === userId,
        canManageRepos: isRepoManager(server.role),
        canRemove: isComputerSteward(server.role, computer.attachedByUserId, userId ?? undefined),
        computerId: input.computerId,
        defaultReposFolder: computer.inventory?.defaultReposFolder ?? null,
        name: computer.inventory?.name?.trim() || 'this Device',
        reposFolder: computer.reposFolder,
        serverId: input.serverId,
    };
}

export type RepoFolderAccess = Awaited<ReturnType<typeof readRepoFolderAccess>>;

export async function requireRepoFolderEditor(
    db: Reader,
    userId: string | null,
    input: { computerId: string; serverId: string }
) {
    const access = await readRepoFolderAccess(db, userId, input);
    if (!(access.canEdit && userId)) {
        throw new RepoFolderRefusalError(
            'denied',
            `Only the person who attached ${access.name} can link a folder or set its Repos folder, because a folder lets Captains and Tasks into their own checkout.`
        );
    }
    return { ...access, userId };
}

export async function requireRepoFolderRemover(
    db: Reader,
    userId: string | null,
    input: { computerId: string; serverId: string }
) {
    const access = await readRepoFolderAccess(db, userId, input);
    if (!access.canRemove) {
        throw new RepoFolderRefusalError(
            'denied',
            `Only the person who attached ${access.name}, an Owner, or an Admin can remove a folder there.`
        );
    }
    return access;
}

export async function requireRepoManager(db: Reader, userId: string | null, serverId: string) {
    const server = await requireRepoMember(db, userId, serverId);
    if (!isRepoManager(server.role)) {
        throw new RepoFolderRefusalError(
            'denied',
            "Only an Owner or Admin adds or removes this Server's repos."
        );
    }
    return server;
}

export async function requireRepoMember(db: Reader, userId: string | null, serverId: string) {
    try {
        return await requireServerMembership(db, userId ? { id: userId } : null, serverId);
    } catch (cause) {
        if (cause instanceof ServerNotFoundError || cause instanceof ServerAccessDeniedError) {
            throw new RepoFolderRefusalError('denied', 'You are not a member of this Server.');
        }
        throw cause;
    }
}

function isRepoManager(role: string) {
    return role === 'owner' || role === 'admin';
}
