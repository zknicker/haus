import type { RepoCheckoutFound, RepoLinkOutcome } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { askComputer, type RepoConnections } from './computer-ask.ts';
import { announceFolders } from './manage-repo-folders.ts';
import { RepoFolderRefusalError } from './repo-errors.ts';
import { requireRepoFolderEditor } from './repo-folder-access.ts';
import { linkRepoFolder } from './repo-folder-write.ts';

interface Scope {
    computerId: string;
    serverId: string;
}

export async function linkRepoFoldersFromApp(
    db: HausDatabase,
    connections: RepoConnections,
    userId: string | null,
    input: Scope & { paths: readonly string[] }
) {
    const editor = await requireRepoFolderEditor(db, userId, input);
    const outcomes: RepoLinkOutcome[] = [];
    try {
        for (const path of input.paths) {
            const checkout = await inspect(connections, editor, path);
            outcomes.push(
                'message' in checkout ? checkout : await linkRepoFolder(db, editor, checkout)
            );
        }
    } finally {
        announceLinks(input, outcomes);
    }
    return { outcomes };
}

export async function linkRepoFolderFromCli(
    db: HausDatabase,
    userId: string,
    input: Scope & RepoCheckoutFound
) {
    const editor = await requireRepoFolderEditor(db, userId, input);
    const outcome = await linkRepoFolder(db, editor, input);
    announceLinks(input, [outcome]);
    return outcome;
}

async function inspect(
    connections: RepoConnections,
    editor: { computerId: string; name: string },
    path: string
) {
    try {
        return await askComputer(connections, editor, { kind: 'inspect', path });
    } catch (cause) {
        if (cause instanceof RepoFolderRefusalError && cause.reason === 'failed') {
            return {
                message: cause.message,
                path,
                reason: 'failed',
                status: 'refused',
            } satisfies RepoLinkOutcome;
        }
        throw cause;
    }
}

function announceLinks(scope: Scope, outcomes: readonly RepoLinkOutcome[]) {
    if (outcomes.some((outcome) => outcome.status === 'linked')) {
        announceFolders(scope);
    }
}
