import type {
    CaptainFolders,
    CreateCaptainFolderInput,
    DeleteCaptainFolderInput,
    MoveCaptainInput,
    RenameCaptainFolderInput,
} from '@haus/api';
import { and, asc, eq, isNull, max } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { agentsTable, captainFolderAgentsTable, captainFoldersTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';

export class CaptainFolderNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CaptainFolderNotFoundError';
    }
}

export async function listCaptainFolders(
    db: HausDatabase,
    member: HausUser | null,
    serverId: string
) {
    const userId = await requireMember(db, member, serverId);
    const folders = await db
        .select({ id: captainFoldersTable.id, name: captainFoldersTable.name })
        .from(captainFoldersTable)
        .where(
            and(eq(captainFoldersTable.serverId, serverId), eq(captainFoldersTable.userId, userId))
        )
        .orderBy(asc(captainFoldersTable.position), asc(captainFoldersTable.createdAt));
    const filed = await db
        .select({
            agentId: captainFolderAgentsTable.agentId,
            folderId: captainFolderAgentsTable.folderId,
        })
        .from(captainFolderAgentsTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, captainFolderAgentsTable.serverId),
                eq(agentsTable.id, captainFolderAgentsTable.agentId)
            )
        )
        .where(
            and(
                eq(captainFolderAgentsTable.serverId, serverId),
                eq(captainFolderAgentsTable.userId, userId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .orderBy(asc(captainFolderAgentsTable.agentId));
    return {
        folders: folders.map((folder) => ({
            agentIds: filed.filter((row) => row.folderId === folder.id).map((row) => row.agentId),
            id: folder.id,
            name: folder.name,
        })),
    } satisfies CaptainFolders;
}

export async function createCaptainFolder(
    db: HausDatabase,
    member: HausUser | null,
    input: CreateCaptainFolderInput
) {
    const userId = await requireMember(db, member, input.serverId);
    if (input.agentId) {
        await requireCaptain(db, input.serverId, input.agentId);
    }
    await db.transaction(async (tx) => {
        const [last] = await tx
            .select({ position: max(captainFoldersTable.position) })
            .from(captainFoldersTable)
            .where(
                and(
                    eq(captainFoldersTable.serverId, input.serverId),
                    eq(captainFoldersTable.userId, userId)
                )
            );
        const id = createOpaqueId('cfd');
        await tx.insert(captainFoldersTable).values({
            id,
            name: input.name,
            position: (last?.position ?? -1) + 1,
            serverId: input.serverId,
            userId,
        });
        if (input.agentId) {
            await fileCaptain(tx, {
                agentId: input.agentId,
                folderId: id,
                serverId: input.serverId,
                userId,
            });
        }
    });
    return listCaptainFolders(db, member, input.serverId);
}

export async function renameCaptainFolder(
    db: HausDatabase,
    member: HausUser | null,
    input: RenameCaptainFolderInput
) {
    const userId = await requireMember(db, member, input.serverId);
    const renamed = await db
        .update(captainFoldersTable)
        .set({ name: input.name })
        .where(ownFolder(input.serverId, userId, input.folderId))
        .returning({ id: captainFoldersTable.id });
    if (renamed.length === 0) {
        throw new CaptainFolderNotFoundError('No folder exists with that id.');
    }
    return listCaptainFolders(db, member, input.serverId);
}

export async function deleteCaptainFolder(
    db: HausDatabase,
    member: HausUser | null,
    input: DeleteCaptainFolderInput
) {
    const userId = await requireMember(db, member, input.serverId);
    const deleted = await db
        .delete(captainFoldersTable)
        .where(ownFolder(input.serverId, userId, input.folderId))
        .returning({ id: captainFoldersTable.id });
    if (deleted.length === 0) {
        throw new CaptainFolderNotFoundError('No folder exists with that id.');
    }
    return listCaptainFolders(db, member, input.serverId);
}

export async function moveCaptain(
    db: HausDatabase,
    member: HausUser | null,
    input: MoveCaptainInput
) {
    const userId = await requireMember(db, member, input.serverId);
    await requireCaptain(db, input.serverId, input.agentId);
    if (input.folderId === null) {
        await db
            .delete(captainFolderAgentsTable)
            .where(
                and(
                    eq(captainFolderAgentsTable.serverId, input.serverId),
                    eq(captainFolderAgentsTable.userId, userId),
                    eq(captainFolderAgentsTable.agentId, input.agentId)
                )
            );
        return listCaptainFolders(db, member, input.serverId);
    }
    const [folder] = await db
        .select({ id: captainFoldersTable.id })
        .from(captainFoldersTable)
        .where(ownFolder(input.serverId, userId, input.folderId))
        .limit(1);
    if (!folder) {
        throw new CaptainFolderNotFoundError('No folder exists with that id.');
    }
    await fileCaptain(db, {
        agentId: input.agentId,
        folderId: folder.id,
        serverId: input.serverId,
        userId,
    });
    return listCaptainFolders(db, member, input.serverId);
}

async function requireMember(db: HausDatabase, member: HausUser | null, serverId: string) {
    await requireServerMembership(db, member, serverId);
    if (!member) {
        throw new CaptainFolderNotFoundError('Sign in to file Captains in folders.');
    }
    return member.id;
}

async function requireCaptain(db: HausDatabase, serverId: string, agentId: string) {
    const [captain] = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                eq(agentsTable.id, agentId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (!captain) {
        throw new CaptainFolderNotFoundError('No Captain exists with that id.');
    }
}

function ownFolder(serverId: string, userId: string, folderId: string) {
    return and(
        eq(captainFoldersTable.serverId, serverId),
        eq(captainFoldersTable.userId, userId),
        eq(captainFoldersTable.id, folderId)
    );
}

async function fileCaptain(
    db: Pick<HausDatabase, 'insert'>,
    row: { agentId: string; folderId: string; serverId: string; userId: string }
) {
    await db
        .insert(captainFolderAgentsTable)
        .values(row)
        .onConflictDoUpdate({
            set: { folderId: row.folderId },
            target: [
                captainFolderAgentsTable.serverId,
                captainFolderAgentsTable.userId,
                captainFolderAgentsTable.agentId,
            ],
        });
}
