import { existsSync } from 'node:fs';
import {
    type RepoFolderAnswer,
    type RepoFolderOperation,
    type RepoFolderResult,
    repoFolderRequestSchema,
    repoFolderResultSchema,
} from '@haus/api';
import { githubRepositoryOfRemote, readOrigin } from './git.ts';
import { removeHausClone } from './repo-clone-removal.ts';
import {
    hausWorktreesOf,
    inspectRepoFolder,
    prepareReposFolder,
    scanRepoCheckouts,
} from './repo-inspect.ts';

interface FolderScope {
    dataRoot: string;
    serverId: string;
}

export function handleRepoFolderRequest(
    frame: unknown,
    input: FolderScope & {
        send(frame: unknown): boolean;
        track<T>(work: Promise<T>): Promise<T>;
    }
) {
    const parsed = repoFolderRequestSchema.safeParse(frame);
    if (!parsed.success) {
        return false;
    }
    const { requestId } = parsed.data;
    void input.track(
        answerRepoFolderOperation(parsed.data.operation, input)
            .then((answer) => {
                input.send(
                    repoFolderResultSchema.parse({
                        answer,
                        requestId,
                        type: 'repo-folder-result',
                    } satisfies RepoFolderResult)
                );
            })
            .catch((cause: unknown) => {
                console.error(
                    `Repo folder request ${requestId} was not answered: ${cause instanceof Error ? cause.message : cause}`
                );
            })
    );
    return true;
}

export async function answerRepoFolderOperation(
    operation: RepoFolderOperation,
    scope: FolderScope
) {
    try {
        switch (operation.kind) {
            case 'inspect':
                return {
                    kind: 'inspect',
                    ...(await inspectRepoFolder(operation.path)),
                } satisfies RepoFolderAnswer;
            case 'check':
                return {
                    kind: 'check',
                    states: await Promise.all(
                        operation.folders.map(async (folder) => ({
                            path: folder.path,
                            state: await folderState(folder.path, folder.repository),
                        }))
                    ),
                } satisfies RepoFolderAnswer;
            case 'worktrees':
                return {
                    kind: 'worktrees',
                    worktrees: await hausWorktreesOf(operation.path, scope),
                } satisfies RepoFolderAnswer;
            case 'scan':
                return {
                    kind: 'scan',
                    ...(await scanRepoCheckouts(operation.path)),
                } satisfies RepoFolderAnswer;
            case 'prepare-repos-folder':
                return {
                    kind: 'prepare-repos-folder',
                    ...(await prepareReposFolder(operation.path, scope)),
                } satisfies RepoFolderAnswer;
            case 'remove-clone':
                return {
                    kind: 'remove-clone',
                    ...(await removeHausClone(operation, scope)),
                } satisfies RepoFolderAnswer;
            default: {
                const exhaustive: never = operation;
                return exhaustive;
            }
        }
    } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        return {
            error: message.trim().slice(0, 500) || 'The folder request failed.',
            kind: 'failed',
        } satisfies RepoFolderAnswer;
    }
}

async function folderState(path: string, repository: string) {
    if (!existsSync(path)) {
        return 'missing' as const;
    }
    const url = await readOrigin(path);
    return url !== null && githubRepositoryOfRemote(url) === repository
        ? ('present' as const)
        : ('other-origin' as const);
}
