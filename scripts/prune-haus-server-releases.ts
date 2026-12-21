#!/usr/bin/env bun

import { lstat, readdir, readlink, rm } from 'node:fs/promises';
import { basename, join } from 'node:path';

export const retainedReleaseCount = 5;

const revisionPattern = /^[0-9a-f]{40}$/u;

export interface InstalledRelease {
    installedAtMs: number;
    revision: string;
}

interface ReleaseSelectionInput {
    protectedRevisions: readonly string[];
    releases: readonly InstalledRelease[];
    retainCount: number;
}

interface PruneHausReleasesInput {
    activeRevision: string;
    deployRoot: string;
    log(line: string): void;
    previousRevision: string | null;
    retainCount?: number;
}

export function selectReleasesToPrune(input: ReleaseSelectionInput) {
    const keep = new Set(input.protectedRevisions);
    const newestFirst = [...input.releases].sort(
        (left, right) =>
            right.installedAtMs - left.installedAtMs || right.revision.localeCompare(left.revision)
    );
    for (const release of newestFirst.slice(0, input.retainCount)) {
        keep.add(release.revision);
    }
    return newestFirst
        .filter((release) => !keep.has(release.revision))
        .map((release) => release.revision);
}

export async function pruneHausReleases(input: PruneHausReleasesInput) {
    const releasesRoot = join(input.deployRoot, 'releases');
    const removed: string[] = [];
    try {
        const currentRevision = await readCurrentRevision(input.deployRoot);
        const protectedRevisions = [
            input.activeRevision,
            input.previousRevision,
            currentRevision,
        ].filter((revision): revision is string => revision !== null);
        const unrecognized = protectedRevisions.find((revision) => !revisionPattern.test(revision));
        if (unrecognized !== undefined) {
            throw new Error(
                `Protected release ${JSON.stringify(unrecognized)} is not a full Git SHA.`
            );
        }
        const releases = await listInstalledReleases(releasesRoot);
        const candidates = selectReleasesToPrune({
            protectedRevisions,
            releases,
            retainCount: input.retainCount ?? retainedReleaseCount,
        });
        for (const revision of candidates) {
            const releaseRoot = join(releasesRoot, revision);
            try {
                await rm(releaseRoot, { recursive: true });
                removed.push(revision);
                input.log(`Removed old Haus Server release ${revision}.`);
            } catch (error) {
                input.log(
                    `::warning::Could not remove Haus Server release ${revision}: ${describe(error)}`
                );
            }
        }
        input.log(
            `Kept ${releases.length - candidates.length} Haus Server releases; removed ${removed.length}.`
        );
    } catch (error) {
        input.log(`::warning::Haus Server release pruning stopped: ${describe(error)}`);
    }
    return removed;
}

async function listInstalledReleases(releasesRoot: string) {
    const releases: InstalledRelease[] = [];
    for (const name of await readdir(releasesRoot)) {
        if (!revisionPattern.test(name)) {
            continue;
        }
        const stat = await lstat(join(releasesRoot, name));
        if (stat.isDirectory() && !stat.isSymbolicLink()) {
            releases.push({ installedAtMs: stat.mtimeMs, revision: name });
        }
    }
    return releases;
}

async function readCurrentRevision(deployRoot: string) {
    try {
        return basename(await readlink(join(deployRoot, 'current')));
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
}

function describe(error: unknown) {
    return error instanceof Error ? error.message : String(error);
}

if (import.meta.main) {
    const [deployRoot, activeRevision, previousRevision, ...extra] = process.argv.slice(2);
    if (!(deployRoot && activeRevision && revisionPattern.test(activeRevision)) || extra.length) {
        console.log(
            '::warning::Usage: prune-haus-server-releases DEPLOY_ROOT FULL_GIT_SHA [PREVIOUS_FULL_GIT_SHA]; skipped pruning.'
        );
    } else {
        await pruneHausReleases({
            activeRevision,
            deployRoot,
            log: (line) => console.log(line),
            previousRevision: previousRevision || null,
        });
    }
}
