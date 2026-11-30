import type { RepoCheckoutFound } from '@haus/api';
import { eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import { announceFolders } from './manage-repo-folders.ts';
import { recordHausClone } from './repo-folder-write.ts';

export async function recordRepoClone(
    db: HausDatabase,
    computerId: string,
    clone: RepoCheckoutFound
) {
    const [computer] = await db
        .select({ serverId: computersTable.serverId })
        .from(computersTable)
        .where(eq(computersTable.id, computerId))
        .limit(1);
    if (!computer) {
        return;
    }
    const device = { computerId, serverId: computer.serverId };
    if (await recordHausClone(db, device, clone)) {
        announceFolders(device);
    }
}
