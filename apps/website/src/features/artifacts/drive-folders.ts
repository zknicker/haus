import {
    type ArtifactFolderEntry,
    type ArtifactMetadata,
    artifactPathAncestors,
    artifactPathBasename,
    artifactPathIsInside,
    artifactPathKey,
    artifactPathParent,
} from '@haus/api';
import { type ArtifactFolderTone, artifactFolderTones } from './icons/artifact-folder-icon.tsx';

export interface ArtifactFolderCrumb {
    label: string;
    path: string;
}

export function artifactFolderCrumbs(folder: string): ArtifactFolderCrumb[] {
    if (folder === '') {
        return [];
    }
    return [...artifactPathAncestors(folder), folder].map((path) => ({
        label: artifactPathBasename(path),
        path,
    }));
}

const tintedTones = artifactFolderTones.filter((tone) => tone !== 'neutral');

export function artifactFolderTone(path: string): ArtifactFolderTone {
    let hash = 0x81_1c_9d_c5;
    for (const char of artifactPathKey(path)) {
        hash ^= char.codePointAt(0) ?? 0;
        hash = Math.imul(hash, 0x01_00_01_93);
    }
    return tintedTones[(hash >>> 0) % tintedTones.length] ?? 'blue';
}

export function artifactFolderPreviews(
    folders: readonly Pick<ArtifactFolderEntry, 'path'>[],
    artifacts: readonly ArtifactMetadata[],
    limit = 3
): Map<string, ArtifactMetadata[]> {
    const previews = new Map(folders.map((folder) => [folder.path, [] as ArtifactMetadata[]]));
    for (const artifact of artifacts) {
        const folder = folders.find((entry) => artifactPathIsInside(artifact.path, entry.path));
        const bucket = folder ? previews.get(folder.path) : undefined;
        if (bucket && bucket.length < limit) {
            bucket.push(artifact);
        }
    }
    return previews;
}

export function artifactMoveTarget(path: string, folder: string): string | null {
    if (artifactPathKey(artifactPathParent(path)) === artifactPathKey(folder)) {
        return null;
    }
    if (
        folder !== '' &&
        (artifactPathKey(folder) === artifactPathKey(path) || artifactPathIsInside(folder, path))
    ) {
        return null;
    }
    const name = artifactPathBasename(path);
    return folder ? `${folder}/${name}` : name;
}

export function artifactFolderWithin(path: string, folder: string): string {
    const parent = artifactPathParent(path);
    if (folder === '' || artifactPathKey(parent) === artifactPathKey(folder)) {
        return folder === '' ? parent : '';
    }
    return artifactPathIsInside(parent, folder) ? parent.slice(folder.length + 1) : parent;
}

export function middleTruncatedName(name: string, max = 20): string {
    const characters = [...name];
    if (characters.length <= max) {
        return name;
    }
    const head = Math.ceil((max - 1) / 2);
    const tail = max - 1 - head;
    return `${characters.slice(0, head).join('')}…${characters.slice(-tail).join('')}`;
}
