import {
    type ArtifactMetadata,
    type ArtifactPublicLink,
    artifactPathKey,
    artifactPathParent,
} from '@haus/api';
import { notifyManager } from '@tanstack/react-query';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { useArtifactSave } from '../../hooks/artifacts/use-artifact-save.ts';
import { useArtifactZipDownload } from '../../hooks/artifacts/use-artifact-zip-download.ts';
import { useServerContext } from '../servers/server-context.ts';
import { appLink } from '../servers/server-routes.ts';
import { runElsewhereItem, useElsewhereOpeners } from '../shell/open-elsewhere-items.tsx';
import {
    type ArtifactAction,
    canDeleteArtifact,
    type FileActionId,
    type FileActionSurface,
    type FolderActionId,
    fileActions,
    folderActions,
} from './artifact-actions.ts';
import { ArtifactDeleteDialog, type ArtifactDeleteTarget } from './artifact-delete-dialog.tsx';
import { artifactPath } from './artifact-format.ts';
import { copyArtifactLink, copyArtifactPathText } from './artifact-link.ts';
import { ArtifactMoveDialog, type ArtifactMoveTarget } from './artifact-move-dialog.tsx';
import { ArtifactRenameDialog } from './artifact-rename-dialog.tsx';
import type { ArtifactRenameTarget } from './artifact-rename.ts';
import { DriveDeletedDialog } from './drive-deleted-dialog.tsx';
import { driveFolderIsFixed } from './drive-places.ts';
import { rememberLibraryItem } from './library-focus.ts';
import { libraryHref } from './library-params.ts';
import { useArtifactCreatorDirectory } from './use-artifact-creator-directory.ts';
import { usePublicLinkActions } from './use-public-link-actions.ts';

export type ActionFile = Pick<
    ArtifactMetadata,
    'artifact_id' | 'creator' | 'filename' | 'path' | 'revision_id' | 'stable_url' | 'version_url'
>;

export interface ArtifactActions {
    endRename: (rowKey: string | null) => void;
    fileActions: (
        file: ActionFile,
        publicLink: ArtifactPublicLink | null
    ) => ArtifactAction<FileActionId>[];
    folderActions: (path: string) => ArtifactAction<FolderActionId>[];
    renaming: ArtifactRenameTarget | null;
    returnRename: (renamedKey: string, rowKey: string) => void;
    runFile: (id: FileActionId, file: ActionFile) => void;
    runFolder: (id: FolderActionId, path: string) => void;
}

export function useArtifactActions(input: {
    folder?: string;
    fileHref?: (file: ActionFile) => string;
    onOpenFile?: (file: ActionFile) => void;
    onOpenFolder?: (path: string) => void;
    onRenamed?: (rowKey: string) => void;
    onRenameRefused?: (renamedKey: string, rowKey: string) => void;
    onShowHistory?: () => void;
    onShowInFolder?: (folder: string, key: string) => void;
    serverId: string;
    slug: string;
    surface: FileActionSurface;
}) {
    const { onOpenFile, onOpenFolder, serverId, slug, surface } = input;
    const { server } = useServerContext();
    const directory = useArtifactCreatorDirectory(serverId);
    const navigate = useNavigate();
    const elsewhere = useElsewhereOpeners();
    const { saveFile } = useArtifactSave(serverId);
    const { downloadZip } = useArtifactZipDownload(serverId);
    const publicLinks = usePublicLinkActions(serverId);
    const [renaming, setRenaming] = React.useState<ArtifactRenameTarget | null>(null);
    const [moving, setMoving] = React.useState<ArtifactMoveTarget | null>(null);
    const [deleting, setDeleting] = React.useState<ArtifactDeleteTarget | null>(null);
    const [deletedIn, setDeletedIn] = React.useState<string | null>(null);
    const fileTarget = (file: ActionFile) =>
        ({
            artifactId: file.artifact_id,
            kind: 'file',
            path: file.path,
            revisionId: file.revision_id,
        }) as const;
    const folderView = (folder: string) => ({ creator: null, folder, kind: 'all' }) as const;
    const context = (path: string) => ({
        canOpenElsewhere: elsewhere !== null,
        canShowInFolder:
            input.folder === undefined ||
            artifactPathKey(artifactPathParent(path)) !== artifactPathKey(input.folder),
    });
    const showInFolder = (path: string, key: string) => {
        const folder = artifactPathParent(path);
        rememberLibraryItem(folder, key);
        if (input.onShowInFolder) {
            input.onShowInFolder(folder, key);
        } else {
            navigate(libraryHref(slug, folderView(folder)));
        }
    };

    const actions: ArtifactActions = {
        endRename: (rowKey) => {
            if (rowKey !== null) {
                input.onRenamed?.(rowKey);
            }
            notifyManager.schedule(() => setRenaming(null));
        },
        fileActions: (file, publicLink) =>
            fileActions(surface, {
                ...context(file.path),
                canDelete: canDeleteArtifact({
                    creator: file.creator,
                    isSelf: directory.isSelf,
                    role: server.role,
                }),
                canDisablePublicLink: publicLink?.can_disable ?? false,
            }),
        folderActions: (path) =>
            folderActions({ ...context(path), isFixed: driveFolderIsFixed(path) }),
        renaming: surface === 'library' ? renaming : null,
        returnRename: (renamedKey, rowKey) => input.onRenameRefused?.(renamedKey, rowKey),
        runFile: (id, file) => {
            switch (id) {
                case 'open':
                    onOpenFile?.(file);
                    return;
                case 'open-new-window':
                case 'open-on-right':
                    runElsewhereItem(
                        elsewhere,
                        id,
                        input.fileHref?.(file) ?? artifactPath(slug, file.artifact_id)
                    );
                    return;
                case 'show-in-folder':
                    showInFolder(file.path, file.artifact_id);
                    return;
                case 'download':
                    void saveFile({ artifactId: file.artifact_id, revisionId: file.revision_id });
                    return;
                case 'copy-link':
                    void copyArtifactLink(file.stable_url);
                    return;
                case 'copy-revision-link':
                    void copyArtifactLink(file.version_url, 'Revision link copied');
                    return;
                case 'copy-public-link':
                    void publicLinks.copy(file.artifact_id);
                    return;
                case 'disable-public-link':
                    void publicLinks.disable(file.artifact_id);
                    return;
                case 'copy-path':
                    void copyArtifactPathText(file.path);
                    return;
                case 'rename':
                    setRenaming(fileTarget(file));
                    return;
                case 'move':
                    setMoving([fileTarget(file)]);
                    return;
                case 'history':
                    if (input.onShowHistory) {
                        input.onShowHistory();
                    } else {
                        navigate(`${artifactPath(slug, file.artifact_id)}#revisions`);
                    }
                    return;
                case 'delete':
                    setDeleting({
                        artifactId: file.artifact_id,
                        filename: file.filename,
                        path: file.path,
                    });
                    return;
            }
        },
        runFolder: (id, path) => {
            switch (id) {
                case 'open':
                    onOpenFolder?.(path);
                    return;
                case 'download':
                    void downloadZip({ paths: [path], root: artifactPathParent(path) });
                    return;
                case 'open-new-window':
                case 'open-on-right':
                    runElsewhereItem(elsewhere, id, libraryHref(slug, folderView(path)));
                    return;
                case 'show-in-folder':
                    showInFolder(path, path);
                    return;
                case 'copy-link':
                    void copyArtifactLink(appLink(libraryHref(slug, folderView(path))));
                    return;
                case 'copy-path':
                    void copyArtifactPathText(path);
                    return;
                case 'rename':
                    setRenaming({ kind: 'folder', path });
                    return;
                case 'move':
                    setMoving([{ kind: 'folder', path }]);
                    return;
                case 'recently-deleted':
                    setDeletedIn(path);
                    return;
            }
        },
    };

    const dialogs = (
        <>
            {surface === 'viewer' ? (
                <ArtifactRenameDialog
                    onClose={() => setRenaming(null)}
                    serverId={serverId}
                    target={renaming}
                />
            ) : null}
            <ArtifactMoveDialog
                onClose={() => setMoving(null)}
                serverId={serverId}
                target={moving}
            />
            <ArtifactDeleteDialog
                onClose={() => setDeleting(null)}
                onDeleted={
                    surface === 'viewer'
                        ? ({ path }) =>
                              navigate(libraryHref(slug, folderView(artifactPathParent(path))), {
                                  replace: true,
                              })
                        : undefined
                }
                serverId={serverId}
                target={deleting}
            />
            <DriveDeletedDialog
                folder={deletedIn}
                onClose={() => setDeletedIn(null)}
                serverId={serverId}
            />
        </>
    );
    return { actions, dialogs } satisfies { actions: ArtifactActions; dialogs: React.ReactNode };
}
