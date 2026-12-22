import type { McpConnection } from '@haus/api';
import { useGithubInstallCandidates } from '../../../hooks/github/use-github-install-candidates.ts';
import { useGithubInstallations } from '../../../hooks/github/use-github-installations.ts';
import { useRepoAccess } from '../../../hooks/repos/use-repo-access.ts';
import { useRepos } from '../../../hooks/repos/use-repos.ts';
import { githubReposState } from './github-org-sections.ts';

export function useGithubRepos(input: {
    canManage: boolean;
    connection: McpConnection | null;
    serverId: string;
}) {
    const { canManage, connection, serverId } = input;
    const signedIn = connection?.connected ? connection : null;
    const repos = useRepos(serverId);
    const installations = useGithubInstallations(serverId, connection?.id ?? null);
    const candidates = useGithubInstallCandidates(
        serverId,
        canManage && signedIn ? signedIn.id : null
    );
    const access = useRepoAccess(serverId);

    return {
        isRechecking: access.isFetching,
        recheck: () => void access.refetch(),
        retry: () => {
            void repos.refetch();
            void installations.refetch();
        },
        state: githubReposState({
            access: access.data,
            accountLogin: signedIn?.accountLabel ?? null,
            candidates: signedIn ? candidates.data : [],
            error: repos.error ?? installations.error,
            installations: connection ? installations.data : [],
            list: repos.data,
        }),
    };
}
