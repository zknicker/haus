import { availableProjectKey } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { archiveProjectFolder } from '../drive/project-folder.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { violatesConstraint } from '../postgres/constraint-violation.ts';
import { projectsTable, taskKeysTable } from '../postgres/schema.ts';
import { insertTaskKeyEntry, keyHasNumbered } from '../tasks/task-key-ledger.ts';
import { ProjectKeyError } from './project-errors.ts';

export async function claimProjectKey(
    tx: HausDatabase,
    input: { serverId: string; name: string; key?: string }
) {
    const { serverId } = input;
    const ledger = await tx
        .select({ id: taskKeysTable.id, key: taskKeysTable.key, owner: projectsTable.chatId })
        .from(taskKeysTable)
        .leftJoin(projectsTable, eq(projectsTable.taskKeyId, taskKeysTable.id))
        .where(eq(taskKeysTable.serverId, serverId));
    const key =
        input.key ??
        availableProjectKey(
            input.name,
            new Set(ledger.filter((row) => row.owner !== null).map((row) => row.key))
        );
    if (!key) {
        throw new ProjectKeyError('TASK_KEY_TAKEN', input.name);
    }
    const entry = ledger.find((row) => row.key === key);
    if (entry?.owner) {
        throw new ProjectKeyError('TASK_KEY_TAKEN', key);
    }
    if (entry) {
        const movedFiles = await archiveProjectFolder(tx, { key, serverId });
        return { taskKeyId: entry.id, movedFiles };
    }
    return { taskKeyId: await insertTaskKeyEntry(tx, { key, serverId }), movedFiles: 0 };
}

export async function renameProjectKey(
    tx: Pick<HausDatabase, 'select' | 'update'>,
    input: { key: string; serverId: string; taskKeyId: string }
) {
    if (await keyHasNumbered(tx, { keyId: input.taskKeyId, serverId: input.serverId })) {
        throw new ProjectKeyError('PROJECT_KEY_FIXED', input.key);
    }
    try {
        await tx
            .update(taskKeysTable)
            .set({ key: input.key })
            .where(
                and(
                    eq(taskKeysTable.serverId, input.serverId),
                    eq(taskKeysTable.id, input.taskKeyId)
                )
            );
    } catch (error) {
        if (violatesConstraint(error, 'task_keys_server_key_key')) {
            throw new ProjectKeyError('TASK_KEY_TAKEN', input.key);
        }
        throw error;
    }
}
