import { Button } from '@heroui/react';
import { useNavigate } from 'react-router-dom';
import { useGithubStartInstall } from '../../../hooks/github/use-github-start-install.ts';
import { useRepos } from '../../../hooks/repos/use-repos.ts';
import type { ServerGithubProblem } from './repos-page-status.ts';
import { ServerGithubBanner } from './server-github-banner.tsx';

export function ReposProblem(props: {
    canManage: boolean;
    problem: ServerGithubProblem;
    serverId: string;
    githubPage: string | null;
}) {
    return <ServerGithubBanner action={<ProblemAction {...props} />} problem={props.problem} />;
}

function ProblemAction({
    canManage,
    problem,
    serverId,
    githubPage,
}: {
    canManage: boolean;
    problem: ServerGithubProblem;
    serverId: string;
    githubPage: string | null;
}) {
    const navigate = useNavigate();
    const repos = useRepos(serverId);
    if (problem.kind === 'unavailable') {
        return (
            <Button
                isPending={repos.isFetching}
                onPress={() => void repos.refetch()}
                size="sm"
                variant="secondary"
            >
                Recheck
            </Button>
        );
    }
    if (!canManage) {
        return null;
    }
    if (problem.kind === 'no-installation') {
        return <InstallButton connectionId={problem.connectionId} serverId={serverId} />;
    }
    if (githubPage === null) {
        return null;
    }
    return (
        <Button onPress={() => navigate(githubPage)} size="sm" variant="secondary">
            {problem.kind === 'unreachable' ? 'Manage access' : 'Set up GitHub'}
        </Button>
    );
}

function InstallButton({ connectionId, serverId }: { connectionId: string; serverId: string }) {
    const install = useGithubStartInstall(serverId, connectionId);
    return (
        <Button
            isPending={install.isPending}
            onPress={() => void install.start()}
            size="sm"
            variant="secondary"
        >
            Install on GitHub
        </Button>
    );
}
