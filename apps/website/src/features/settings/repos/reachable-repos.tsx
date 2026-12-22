import { useRepoReachablePrefetch } from '../../../hooks/repos/use-repo-reachable.ts';

export function ReachableRepos({ owner, serverId }: { owner: string; serverId: string }) {
    useRepoReachablePrefetch(serverId, owner);
    return null;
}
