import type { Issue } from '@haus/api';
import { createRoot } from 'react-dom/client';
import { TrpcTestProvider } from '../../test-support/trpc-test-provider.tsx';
import { IssueProperties } from './issue-properties.tsx';

const issue: Issue = {
    assignee: null,
    closedAt: null,
    closedSubIssueCount: 0,
    code: 'GEN-1',
    createdAt: '2026-12-01T12:00:00.000Z',
    creator: { kind: 'user', userId: 'usr_1' },
    description: '',
    dueOn: '2026-12-27',
    id: 'iss_1',
    labelIds: [],
    number: 1,
    parentId: null,
    priority: 'normal',
    projectId: 'cht_all',
    serverId: 'srv_1',
    state: { id: 'todo', type: 'open' },
    subIssueCount: 0,
    taskIds: [],
    title: 'Ship avatar uploads end to end',
    updatedAt: '2026-12-01T12:00:00.000Z',
    version: 1,
};

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(
    <TrpcTestProvider>
        <IssueProperties issue={issue} />
    </TrpcTestProvider>
);
