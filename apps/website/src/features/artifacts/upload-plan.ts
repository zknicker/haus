import { artifactPathAncestors, artifactPathKey, parseArtifactPath } from '@haus/api';

export interface UploadSource<F> {
    file: F;
    relativePath: string;
}

export interface PlannedUpload<F> {
    file: F;
    path: string;
}

export interface RejectedUpload {
    message: string;
    path: string;
}

export interface UploadPlan<F> {
    additions: PlannedUpload<F>[];
    rejected: RejectedUpload[];
    replacements: PlannedUpload<F>[];
    skippedNoise: number;
    unchanged: PlannedUpload<F>[];
}

export function planArtifactUpload<F>(
    sources: readonly UploadSource<F>[],
    folder: string,
    existingPaths: readonly string[]
): UploadPlan<F> {
    const existingFiles = new Set(existingPaths.map(artifactPathKey));
    const existingFolders = new Set(
        existingPaths.flatMap((path) => artifactPathAncestors(path).map(artifactPathKey))
    );
    const plan: UploadPlan<F> = {
        additions: [],
        rejected: [],
        replacements: [],
        skippedNoise: 0,
        unchanged: [],
    };
    const accepted: PlannedUpload<F>[] = [];
    const acceptedKeys = new Set<string>();

    for (const source of sources) {
        if (isNoisePath(source.relativePath)) {
            plan.skippedNoise += 1;
            continue;
        }
        const raw = folder ? `${folder}/${source.relativePath}` : source.relativePath;
        const parsed = parseArtifactPath(raw);
        if (!parsed.ok) {
            plan.rejected.push({ message: parsed.message, path: raw });
            continue;
        }
        const problem = conflict(parsed.path, { acceptedKeys, existingFiles, existingFolders });
        if (problem) {
            plan.rejected.push({ message: problem, path: parsed.path });
            continue;
        }
        acceptedKeys.add(artifactPathKey(parsed.path));
        accepted.push({ file: source.file, path: parsed.path });
    }

    for (const upload of accepted) {
        const shadowed = artifactPathAncestors(upload.path).find((ancestor) =>
            acceptedKeys.has(artifactPathKey(ancestor))
        );
        if (shadowed) {
            plan.rejected.push({
                message: `"${shadowed}" is also uploaded as a file.`,
                path: upload.path,
            });
        } else if (existingFiles.has(artifactPathKey(upload.path))) {
            plan.replacements.push(upload);
        } else {
            plan.additions.push(upload);
        }
    }
    return plan;
}

export function skipUnchangedReplacements<F>(
    plan: UploadPlan<F>,
    digests: ReadonlyMap<string, string>,
    current: ReadonlyMap<string, string>
): UploadPlan<F> {
    const same = (upload: PlannedUpload<F>) => {
        const digest = digests.get(upload.path);
        return digest !== undefined && digest === current.get(artifactPathKey(upload.path));
    };
    return {
        ...plan,
        replacements: plan.replacements.filter((upload) => !same(upload)),
        unchanged: [...plan.unchanged, ...plan.replacements.filter(same)],
    };
}

const noiseNames = new Set(['.ds_store', 'thumbs.db', 'desktop.ini', 'icon\r']);
const noiseFolders = new Set(['__macosx', '.spotlight-v100', '.trashes', '.fseventsd']);

export function isNoisePath(relativePath: string): boolean {
    const segments = relativePath.split('/');
    const name = (segments.at(-1) ?? '').toLowerCase();
    return (
        noiseNames.has(name) ||
        name.startsWith('._') ||
        segments.slice(0, -1).some((segment) => noiseFolders.has(segment.toLowerCase()))
    );
}

function conflict(
    path: string,
    sets: {
        acceptedKeys: ReadonlySet<string>;
        existingFiles: ReadonlySet<string>;
        existingFolders: ReadonlySet<string>;
    }
): string | null {
    const key = artifactPathKey(path);
    if (sets.acceptedKeys.has(key)) {
        return 'Another file in this upload has the same name.';
    }
    if (sets.existingFolders.has(key)) {
        return 'A folder with this name already exists.';
    }
    const fileAbove = artifactPathAncestors(path).find((ancestor) =>
        sets.existingFiles.has(artifactPathKey(ancestor))
    );
    return fileAbove ? `"${fileAbove}" is a file, not a folder.` : null;
}
