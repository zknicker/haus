import type { IssueDetail, ServerSettings } from '@haus/api';
import { Toast } from '@heroui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { httpLink } from '@trpc/client';
import { getQueryKey } from '@trpc/react-query';
import { createRoot } from 'react-dom/client';
import { IssueProperties } from '../features/issues/issue-properties.tsx';
import { AgentSettingsGroup } from '../features/settings/server/agent-settings-group.tsx';
import { useIssue } from '../hooks/issues/use-issue.ts';
import { hausTrpc } from './haus-server.tsx';

const serverId = 'srv_1';
const issueId = 'iss_1';
const createdAt = '2026-12-01T12:00:00.000Z';

const settings: ServerSettings = { idleCompaction: false };
const detail: IssueDetail = {
    comments: [],
    events: [],
    issue: {
        assignee: null,
        closedAt: null,
        closedSubIssueCount: 0,
        code: 'GEN-1',
        createdAt,
        creator: { kind: 'user', userId: 'usr_1' },
        description: '',
        dueOn: null,
        id: issueId,
        labelIds: [],
        number: 1,
        parentId: null,
        priority: 'normal',
        projectId: 'cht_all',
        serverId,
        state: { id: 'todo', type: 'open' },
        subIssueCount: 0,
        taskIds: [],
        title: 'Ship avatar uploads end to end',
        updatedAt: createdAt,
        version: 4,
    },
    pullRequests: [],
    subIssues: [],
    subscribed: false,
};

const client = hausTrpc.createClient({
    links: [httpLink({ url: new URLSearchParams(location.search).get('api') ?? '' })],
});
const queryClient = new QueryClient();
queryClient.setQueryData(getQueryKey(hausTrpc.server.settings, { serverId }, 'query'), settings);
queryClient.setQueryData(getQueryKey(hausTrpc.issue.get, { issueId, serverId }, 'query'), detail);

function OpenIssue() {
    const { data } = useIssue(serverId, issueId);
    return data ? <IssueProperties issue={data.issue} /> : null;
}

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(
    <QueryClientProvider client={queryClient}>
        <hausTrpc.Provider client={client} queryClient={queryClient}>
            <AgentSettingsGroup isOwner serverId={serverId} />
            <OpenIssue />
            <Toast.Provider />
        </hausTrpc.Provider>
    </QueryClientProvider>
);
