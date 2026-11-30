import { useRepos } from '../../../hooks/repos/use-repos.ts';
import { useConnections } from '../../../hooks/servers/use-connections.ts';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { useConnectionSignIn } from '../mcp/use-connection-sign-in.ts';
import { serverGithubProblem } from '../repos/repos-page-status.ts';
import { ReposProblem } from '../repos/repos-problem.tsx';
import { GithubConnectionSection } from './github-connection-section.tsx';
import { githubConnection, githubConnectionState } from './github-connection-state.ts';
import { GithubInstallationsSection } from './github-installations-section.tsx';
import { GithubSetupNotice } from './github-setup-notice.tsx';

export function GithubSettings({ serverId }: { serverId: string }) {
    const connections = useConnections(serverId);
    const connection = connections.data ? githubConnection(connections.data) : null;
    const signIn = useConnectionSignIn({
        connected: connection?.connected ?? false,
        connectionId: connection?.id ?? '',
        serverId,
    });
    const state = githubConnectionState({
        connecting: signIn.connecting,
        connections: connections.data,
        error: connections.error,
    });

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="GitHub" />
            <GithubSetupNotice />
            {state.kind === 'connected' ? <GithubProblem serverId={serverId} /> : null}
            <GithubConnectionSection
                onRetry={() => void connections.refetch()}
                serverId={serverId}
                signIn={signIn}
                state={state}
            />
            {connection ? (
                <GithubInstallationsSection
                    connected={connection.connected}
                    connectionId={connection.id}
                    serverId={serverId}
                />
            ) : null}
        </SettingsPageColumn>
    );
}

function GithubProblem({ serverId }: { serverId: string }) {
    const repos = useRepos(serverId);
    const problem = repos.data ? serverGithubProblem(repos.data) : null;
    if (!(repos.data && problem) || problem.kind === 'github-not-connected') {
        return null;
    }
    return (
        <ReposProblem
            canManage={repos.data.canManage}
            githubPage={null}
            problem={problem}
            serverId={serverId}
        />
    );
}
