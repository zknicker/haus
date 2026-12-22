import type { RepoBranches } from '@haus/api';
import * as React from 'react';
import * as z from 'zod';
import { useRepoBranches } from '../../hooks/repos/use-repo-branches.ts';
import { useRepos } from '../../hooks/repos/use-repos.ts';

const homeRepoSchema = z.object({ ref: z.string().nullable(), repo: z.string().nullable() });

export type HomeRepoChoice = z.infer<typeof homeRepoSchema>;

const noRepoChoice: HomeRepoChoice = { ref: null, repo: null };
const listeners = new Set<() => void>();

export function useHomeRepoChoice(serverId: string, projectId: string | undefined) {
    const key = homeRepoKey(serverId, projectId ?? '');
    const stored = React.useSyncExternalStore(subscribe, () => window.localStorage.getItem(key));
    const remembered = React.useMemo(() => parseHomeRepo(stored), [stored]);
    const repos = useRepos(serverId).data?.repos;
    const kept = keptHomeRepo(
        remembered,
        repos?.map((entry) => entry.repository)
    );
    const branches = useRepoBranches(serverId, kept.repo).data;
    const choice: HomeRepoChoice = { ref: keptHomeRef(kept.ref, branches), repo: kept.repo };
    const remember = React.useCallback(
        (next: HomeRepoChoice) => {
            window.localStorage.setItem(key, JSON.stringify(next));
            for (const listener of listeners) {
                listener();
            }
        },
        [key]
    );
    return { choice, remember };
}

export function homeRepoKey(serverId: string, projectId: string) {
    return `haus.home.repo.${serverId}.${projectId}`;
}

export function parseHomeRepo(stored: string | null) {
    const parsed = homeRepoSchema.safeParse(readJson(stored));
    return parsed.success ? parsed.data : noRepoChoice;
}

export function keptHomeRepo(remembered: HomeRepoChoice, repos: readonly string[] | undefined) {
    return remembered.repo === null || !repos || repos.includes(remembered.repo)
        ? remembered
        : noRepoChoice;
}

export function keptHomeRef(ref: string | null, branches: RepoBranches | undefined) {
    if (ref === null || branches?.status !== 'ready' || branches.truncated) {
        return ref;
    }
    return branches.branches.includes(ref) ? ref : null;
}

function readJson(stored: string | null) {
    try {
        const parsed: unknown = JSON.parse(stored ?? 'null');
        return parsed;
    } catch {
        return null;
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    window.addEventListener('storage', listener);
    return () => {
        listeners.delete(listener);
        window.removeEventListener('storage', listener);
    };
}
