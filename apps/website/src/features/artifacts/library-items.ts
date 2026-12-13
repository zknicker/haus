import type { ArtifactPublicLink, ArtifactRecord } from '@haus/api';
import type { Key, Selection } from 'react-aria-components';

export type LibraryItem =
    | { key: string; kind: 'folder'; path: string }
    | {
          file: ArtifactRecord;
          key: string;
          kind: 'file';
          path: string;
          publicLink: ArtifactPublicLink | null;
      };

export function libraryItems(
    folders: readonly { path: string }[],
    files: readonly ArtifactRecord[],
    publicLinks: Readonly<Record<string, ArtifactPublicLink>>
) {
    return [
        ...folders.map(
            (folder) =>
                ({
                    key: folder.path,
                    kind: 'folder',
                    path: folder.path,
                }) satisfies LibraryItem
        ),
        ...files.map(
            (file) =>
                ({
                    file,
                    key: file.artifact_id,
                    kind: 'file',
                    path: file.path,
                    publicLink: publicLinks[file.artifact_id] ?? null,
                }) satisfies LibraryItem
        ),
    ] satisfies LibraryItem[];
}

export function selectedLibraryItems(keys: Selection, items: readonly LibraryItem[]) {
    if (keys === 'all') {
        return [...items] satisfies LibraryItem[];
    }
    return items.filter((item) => keys.has(item.key));
}

export function isLibraryKeySelected(keys: Selection, key: Key) {
    return keys === 'all' || keys.has(key);
}
