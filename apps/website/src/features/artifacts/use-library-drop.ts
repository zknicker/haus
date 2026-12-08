import * as React from 'react';
import type { UploadSource } from './upload-plan.ts';
import { dropUploadSources } from './upload-sources.ts';

export const libraryDragType = 'application/x-haus-files';

export function useLibraryDrop(input: {
    acceptsFiles: boolean;
    canMoveInto: (folder: string) => boolean;
    folderAt: (target: EventTarget | null) => string | null;
    onFiles: (sources: UploadSource<File>[]) => void;
    onMove: (folder: string) => void;
}) {
    const [isFileTarget, setFileTarget] = React.useState(false);
    const [moveTarget, setMoveTarget] = React.useState<string | null>(null);
    const depth = React.useRef(0);
    const carriesFiles = (event: React.DragEvent) =>
        input.acceptsFiles && event.dataTransfer.types.includes('Files');
    const carriesItems = (event: React.DragEvent) =>
        event.dataTransfer.types.includes(libraryDragType);
    const moveFolderAt = (event: React.DragEvent) => {
        const folder = input.folderAt(event.target);
        return folder !== null && input.canMoveInto(folder) ? folder : null;
    };

    const dropProps = {
        onDragEnd: () => {
            depth.current = 0;
            setMoveTarget(null);
        },
        onDragEnter: (event: React.DragEvent) => {
            if (carriesItems(event)) {
                depth.current += 1;
                setMoveTarget(moveFolderAt(event));
                return;
            }
            if (!carriesFiles(event)) {
                return;
            }
            event.preventDefault();
            depth.current += 1;
            setFileTarget(true);
        },
        onDragLeave: (event: React.DragEvent) => {
            if (!(carriesFiles(event) || carriesItems(event))) {
                return;
            }
            depth.current = Math.max(0, depth.current - 1);
            if (depth.current === 0) {
                setFileTarget(false);
                setMoveTarget(null);
            }
        },
        onDragOver: (event: React.DragEvent) => {
            if (carriesFiles(event)) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'copy';
                return;
            }
            if (!carriesItems(event)) {
                return;
            }
            const folder = moveFolderAt(event);
            setMoveTarget(folder);
            if (folder !== null) {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
            }
        },
        onDrop: (event: React.DragEvent) => {
            if (carriesItems(event)) {
                const folder = moveFolderAt(event);
                depth.current = 0;
                setMoveTarget(null);
                if (folder !== null) {
                    event.preventDefault();
                    input.onMove(folder);
                }
                return;
            }
            if (!carriesFiles(event)) {
                return;
            }
            event.preventDefault();
            depth.current = 0;
            setFileTarget(false);
            void dropUploadSources(event.dataTransfer).then(input.onFiles);
        },
    };

    return { dropProps, isFileTarget, moveTarget };
}
