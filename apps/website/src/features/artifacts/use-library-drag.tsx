import { Chip } from '@heroui/react';
import * as React from 'react';
import { useDragAndDrop } from 'react-aria-components';
import { driveAcceptsFiles, driveFolderIsFixed } from './drive-places.ts';
import { bulkMovePaths } from './library-bulk.ts';
import type { LibraryItem } from './library-items.ts';
import { libraryDragType } from './use-library-drop.ts';

export function useLibraryDrag(input: {
    items: readonly LibraryItem[];
    onMove: (items: readonly LibraryItem[], folder: string) => void;
}) {
    const dragged = React.useRef<LibraryItem[] | null>(null);
    const picked = (keys: Set<React.Key>) => input.items.filter((item) => keys.has(item.key));
    const { dragAndDropHooks } = useDragAndDrop({
        getItems: (keys) => {
            const paths = picked(keys).map((item) => item.path);
            return [{ [libraryDragType]: JSON.stringify(paths), 'text/plain': paths.join('\n') }];
        },
        onDragEnd: () => {
            dragged.current = null;
        },
        onDragStart: (event) => {
            dragged.current = picked(event.keys);
        },
        renderDragPreview: (items) => {
            const paths: unknown = JSON.parse(items[0]?.[libraryDragType] ?? '[]');
            const count = Array.isArray(paths) ? paths.length : 1;
            return <Chip>{count === 1 ? '1 item' : `${count} items`}</Chip>;
        },
    });
    return {
        canMoveInto: (folder: string) =>
            dragged.current !== null &&
            driveAcceptsFiles(folder) &&
            !dragged.current.some((item) => driveFolderIsFixed(item.path)) &&
            bulkMovePaths(
                dragged.current.map((item) => item.path),
                folder
            ) !== null,
        dragAndDropHooks,
        moveInto: (folder: string) => {
            if (dragged.current) {
                input.onMove(dragged.current, folder);
            }
        },
    };
}
