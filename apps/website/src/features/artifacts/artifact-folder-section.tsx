import type { ArtifactMetadata } from '@haus/api';
import { Tooltip } from '@heroui/react';
import { GridListItem, GridListSection } from 'react-aria-components';
import { useArtifactActionsContext } from './artifact-actions-context.ts';
import { ArtifactFolderRow } from './artifact-folder-row.tsx';
import { ArtifactInlineRename } from './artifact-inline-rename.tsx';
import { artifactFolderTone, artifactFolderWithin, middleTruncatedName } from './drive-folders.ts';
import type { DriveFolder } from './drive-places.ts';
import { ArtifactFolderIcon } from './icons/artifact-folder-icon.tsx';
import type { ArtifactLibraryLayout } from './library-layout.ts';
import { useLibraryItemPress } from './library-selection.ts';
import { folderCountLabel, useFolderPeeks } from './use-folder-peeks.ts';

export function ArtifactFolderSection({
    dropTarget,
    folder,
    folders,
    layout,
    onOpen,
    previews,
    serverId,
}: {
    dropTarget: string | null;
    folder: string;
    folders: readonly DriveFolder[];
    layout: ArtifactLibraryLayout;
    onOpen: (path: string) => void;
    previews: ReadonlyMap<string, ArtifactMetadata[]>;
    serverId: string;
}) {
    if (layout === 'list') {
        return (
            <GridListSection aria-label="Folders" className="artifact-file-run" id="folders">
                {folders.map((entry) => (
                    <ArtifactFolderRow
                        dropTarget={dropTarget === entry.path}
                        folder={entry}
                        key={entry.path}
                        onOpen={() => onOpen(entry.path)}
                        previews={previews.get(entry.path) ?? []}
                        serverId={serverId}
                        within={artifactFolderWithin(entry.path, folder)}
                    />
                ))}
            </GridListSection>
        );
    }
    return (
        <GridListSection aria-label="Folders" className="artifact-folder-row" id="folders">
            {folders.map((entry) => (
                <ArtifactFolderTile
                    dropTarget={dropTarget === entry.path}
                    folder={entry}
                    key={entry.path}
                    onOpen={() => onOpen(entry.path)}
                    previews={previews.get(entry.path) ?? []}
                    serverId={serverId}
                    within={artifactFolderWithin(entry.path, folder)}
                />
            ))}
        </GridListSection>
    );
}

function ArtifactFolderTile({
    dropTarget,
    folder,
    onOpen,
    previews,
    serverId,
    within,
}: {
    dropTarget: boolean;
    folder: DriveFolder;
    onOpen: () => void;
    previews: readonly ArtifactMetadata[];
    serverId: string;
    within: string;
}) {
    const actions = useArtifactActionsContext();
    const openOnPress = useLibraryItemPress();
    const peeks = useFolderPeeks(previews, serverId);
    const count = folderCountLabel(folder.file_count);
    const renaming = actions.renaming?.kind === 'folder' && actions.renaming.path === folder.path;
    const name = (
        <span className="artifact-tile__title artifact-tile__title--wrap">
            {middleTruncatedName(folder.name)}
        </span>
    );
    return (
        <GridListItem
            className="artifact-tile artifact-tile--folder artifact-folder-trigger"
            data-move-target={dropTarget || undefined}
            id={folder.path}
            onPress={openOnPress(onOpen)}
            textValue={folder.name}
        >
            <span className="artifact-tile__well">
                <ArtifactFolderIcon
                    previews={peeks}
                    size={56}
                    tone={artifactFolderTone(folder.path)}
                />
            </span>
            {renaming && actions.renaming ? (
                <ArtifactInlineRename serverId={serverId} target={actions.renaming}>
                    {name}
                </ArtifactInlineRename>
            ) : (
                <Tooltip closeDelay={0} delay={600}>
                    <Tooltip.Trigger role="presentation" tabIndex={-1}>
                        {name}
                    </Tooltip.Trigger>
                    <Tooltip.Content>{folder.path}</Tooltip.Content>
                </Tooltip>
            )}
            <span className="artifact-tile__meta">{within ? `${within} · ${count}` : count}</span>
        </GridListItem>
    );
}
