import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export interface RepoFolderTarget {
    computerId: string;
    serverId: string;
}

export function useComputerRepos(target: RepoFolderTarget) {
    return hausTrpc.computer.repos.useQuery(target, queryPolicy.syncedSnapshot);
}

export function useComputerRepoFolderStates(target: RepoFolderTarget, enabled: boolean) {
    return hausTrpc.computer.repoFolderStates.useQuery(target, {
        ...queryPolicy.computerSnapshot,
        enabled,
        retry: false,
    });
}

export function useRemoveRepoFolder(target: RepoFolderTarget) {
    const onSuccess = useDeviceAck(target);
    return hausTrpc.computer.removeRepoFolder.useMutation({ onSuccess });
}

export function useSetReposFolder(target: RepoFolderTarget) {
    const onSuccess = useDeviceAck(target);
    return hausTrpc.computer.setReposFolder.useMutation({ onSuccess });
}

export function useChangeRepoFolder(target: RepoFolderTarget) {
    const onSuccess = useDeviceAck(target);
    return hausTrpc.computer.changeRepoFolder.useMutation({ onSuccess });
}

export function useScanRepoFolders() {
    return hausTrpc.computer.scanRepoFolders.useMutation();
}

export function useLinkRepoFolders(target: RepoFolderTarget) {
    const onSuccess = useDeviceAck(target);
    return hausTrpc.computer.linkRepoFolders.useMutation({ onSuccess });
}

/** `computer.onUpdated` owns the Device's reads; a mutation's ack refetches only its own. */
function useDeviceAck(target: RepoFolderTarget) {
    const utils = hausTrpc.useUtils();
    return () => {
        void utils.computer.repos.invalidate(target);
    };
}
