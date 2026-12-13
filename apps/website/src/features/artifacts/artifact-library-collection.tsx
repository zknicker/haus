import type { ArtifactMetadata, ArtifactRecord } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { type DragAndDropHooks, GridList, type Key } from 'react-aria-components';
import { type ArtifactFileRun, ArtifactFileSection } from './artifact-files.tsx';
import { ArtifactFolderSection } from './artifact-folder-section.tsx';
import type { DriveFolder } from './drive-places.ts';
import type { ArtifactLibraryLayout } from './library-layout.ts';
import { type LibrarySelection, librarySelectionProps } from './library-selection.ts';

export function ArtifactLibraryCollection({
    dragAndDropHooks,
    dropTarget,
    folder,
    folders,
    layout,
    onOpenFile,
    onOpenFolder,
    previews,
    runs,
    selection,
    serverId,
}: {
    dragAndDropHooks: DragAndDropHooks<object>;
    dropTarget: string | null;
    folder: string;
    folders: readonly DriveFolder[];
    layout: ArtifactLibraryLayout;
    onOpenFile: (artifact: ArtifactMetadata) => void;
    onOpenFolder: (path: string) => void;
    previews: ReadonlyMap<string, ArtifactMetadata[]>;
    runs: readonly ArtifactFileRun[];
    selection: LibrarySelection;
    serverId: string;
}) {
    const files = new Map<Key, ArtifactRecord>(
        runs.flatMap((run) => run.rows.map((row) => [row.artifact.artifact_id, row.artifact]))
    );
    const shared = {
        'aria-label': 'Drive',
        dragAndDropHooks,
        onAction: (key: Key) => {
            const file = files.get(key);
            if (file) {
                onOpenFile(file);
            } else {
                onOpenFolder(String(key));
            }
        },
        ...librarySelectionProps(selection),
    };
    const sections: ReactNode = (
        <>
            {folders.length > 0 ? (
                <ArtifactFolderSection
                    dropTarget={dropTarget}
                    folder={folder}
                    folders={folders}
                    layout={layout}
                    onOpen={onOpenFolder}
                    previews={previews}
                    serverId={serverId}
                />
            ) : null}
            {runs.map((run) => (
                <ArtifactFileSection
                    key={run.key}
                    layout={layout}
                    onOpen={onOpenFile}
                    run={run}
                    serverId={serverId}
                />
            ))}
        </>
    );
    return layout === 'grid' ? (
        <GridList {...shared} className="artifact-library-grid" layout="grid">
            {sections}
        </GridList>
    ) : (
        <ListView {...shared} className="artifact-file-list" variant="secondary">
            {sections}
        </ListView>
    );
}
