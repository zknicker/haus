import type { ArtifactCreator } from '@haus/api';
import {
    ArrowUpRight01Icon,
    Copy01Icon,
    CopyLinkIcon,
    Delete02Icon,
    Download01Icon,
    Edit02Icon,
    FileUploadIcon,
    FolderOpenIcon,
    FolderTransferIcon,
    FolderUploadIcon,
    Globe02Icon,
    LayoutRightIcon,
    Link01Icon,
    LinkSquare02Icon,
    RestoreBinIcon,
    Unlink02Icon,
    WorkHistoryIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { HugeiconsIconProps } from '@hugeicons/react';

export type OpenElsewhereActionId = 'open-new-window' | 'open-on-right';

export type FileActionId =
    | 'open'
    | OpenElsewhereActionId
    | 'show-in-folder'
    | 'download'
    | 'copy-link'
    | 'copy-revision-link'
    | 'copy-public-link'
    | 'disable-public-link'
    | 'copy-path'
    | 'rename'
    | 'move'
    | 'history'
    | 'delete';

export type FolderActionId =
    | 'download'
    | 'open'
    | OpenElsewhereActionId
    | 'show-in-folder'
    | 'copy-link'
    | 'copy-path'
    | 'rename'
    | 'move'
    | 'recently-deleted';

export type LibraryAreaActionId = 'upload-files' | 'upload-folder' | 'recently-deleted';

export interface ArtifactAction<Id extends string = string> {
    danger?: boolean;
    group: number;
    icon: HugeiconsIconProps['icon'];
    id: Id;
    label: string;
}

export type FileActionSurface = 'library' | 'viewer';

export interface ItemActionContext {
    canOpenElsewhere: boolean;
    canShowInFolder: boolean;
}

export interface FileActionAccess extends ItemActionContext {
    canDelete: boolean;
    canDisablePublicLink: boolean;
}

export function fileActions(surface: FileActionSurface, access: FileActionAccess) {
    const viewer = surface === 'viewer';
    const actions: (ArtifactAction<FileActionId> | null)[] = [
        viewer ? null : { group: 0, icon: ArrowUpRight01Icon, id: 'open', label: 'Open' },
        ...elsewhereActions(access),
        access.canShowInFolder
            ? { group: 0, icon: FolderOpenIcon, id: 'show-in-folder', label: 'Show in folder' }
            : null,
        { group: 1, icon: Download01Icon, id: 'download', label: 'Download' },
        { group: 1, icon: CopyLinkIcon, id: 'copy-link', label: 'Copy link' },
        viewer
            ? {
                  group: 1,
                  icon: Link01Icon,
                  id: 'copy-revision-link',
                  label: 'Copy link to this revision',
              }
            : null,
        { group: 1, icon: Globe02Icon, id: 'copy-public-link', label: 'Copy public link' },
        access.canDisablePublicLink
            ? {
                  group: 1,
                  icon: Unlink02Icon,
                  id: 'disable-public-link',
                  label: 'Disable public link',
              }
            : null,
        { group: 1, icon: Copy01Icon, id: 'copy-path', label: 'Copy path' },
        { group: 2, icon: Edit02Icon, id: 'rename', label: viewer ? 'Rename…' : 'Rename' },
        { group: 2, icon: FolderTransferIcon, id: 'move', label: 'Move to…' },
        { group: 2, icon: WorkHistoryIcon, id: 'history', label: 'History' },
        access.canDelete
            ? { danger: true, group: 3, icon: Delete02Icon, id: 'delete', label: 'Delete…' }
            : null,
    ];
    return actions.filter((action) => action !== null);
}

function elsewhereActions({ canOpenElsewhere }: Pick<ItemActionContext, 'canOpenElsewhere'>) {
    const actions: ArtifactAction<OpenElsewhereActionId>[] = [
        { group: 0, icon: LayoutRightIcon, id: 'open-on-right', label: 'Open on the right' },
        { group: 0, icon: LinkSquare02Icon, id: 'open-new-window', label: 'Open in new window' },
    ];
    return canOpenElsewhere ? actions : [];
}

const recentlyDeleted = {
    icon: RestoreBinIcon,
    id: 'recently-deleted',
    label: 'Recently deleted',
} as const;

export function folderActions(context: ItemActionContext & { isFixed: boolean }) {
    const rearrange = !context.isFixed;
    const actions: (ArtifactAction<FolderActionId> | null)[] = [
        { group: 0, icon: ArrowUpRight01Icon, id: 'open', label: 'Open' },
        ...elsewhereActions(context),
        context.canShowInFolder
            ? { group: 0, icon: FolderOpenIcon, id: 'show-in-folder', label: 'Show in folder' }
            : null,
        { group: 1, icon: Download01Icon, id: 'download', label: 'Download as zip' },
        { group: 1, icon: CopyLinkIcon, id: 'copy-link', label: 'Copy link' },
        { group: 1, icon: Copy01Icon, id: 'copy-path', label: 'Copy path' },
        rearrange ? { group: 2, icon: Edit02Icon, id: 'rename', label: 'Rename' } : null,
        rearrange ? { group: 2, icon: FolderTransferIcon, id: 'move', label: 'Move to…' } : null,
        { ...recentlyDeleted, group: 3 },
    ];
    return actions.filter((action) => action !== null);
}

export type SelectionActionId = 'download' | 'copy-links' | 'move' | 'delete';

export function selectionActions(access: { deletable: number }) {
    const actions: (ArtifactAction<SelectionActionId> | null)[] = [
        { group: 0, icon: Download01Icon, id: 'download', label: 'Download as zip' },
        { group: 0, icon: CopyLinkIcon, id: 'copy-links', label: 'Copy links' },
        { group: 1, icon: FolderTransferIcon, id: 'move', label: 'Move to…' },
        access.deletable > 0
            ? { danger: true, group: 2, icon: Delete02Icon, id: 'delete', label: 'Delete…' }
            : null,
    ];
    return actions.filter((action) => action !== null);
}

export function libraryAreaActions(access: { acceptsFiles: boolean }) {
    const actions: (ArtifactAction<LibraryAreaActionId> | null)[] = [
        access.acceptsFiles
            ? { group: 0, icon: FileUploadIcon, id: 'upload-files', label: 'Upload files…' }
            : null,
        access.acceptsFiles
            ? { group: 0, icon: FolderUploadIcon, id: 'upload-folder', label: 'Upload folder…' }
            : null,
        { ...recentlyDeleted, group: 1 },
    ];
    return actions.filter((action) => action !== null);
}

export function canDeleteArtifact(input: {
    creator: ArtifactCreator;
    isSelf: (creator: ArtifactCreator) => boolean;
    role: 'owner' | 'admin' | 'member';
}) {
    return input.role === 'owner' || input.role === 'admin' || input.isSelf(input.creator);
}
