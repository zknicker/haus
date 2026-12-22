import { expect, test } from 'bun:test';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    createRealtimeHarness,
    installRealtimeTestDom,
} from '../../test-support/realtime-stream-harness.tsx';
import { useCurrentAgentActivity } from '../agents/use-current-agent-activity.tsx';
import { useAgentLifecycleEvents } from '../servers/use-agent-lifecycle.ts';
import { useAgentContextStream } from './use-agent-context-stream.ts';
import { useAgentUpdateStream } from './use-agent-update-stream.ts';
import { useArtifactUpdateStream } from './use-artifact-update-stream.ts';
import { useChatLifecycleStream } from './use-chat-lifecycle-stream.ts';
import { useChatReadStream } from './use-chat-read-stream.ts';
import { useClaimChangeStream } from './use-claim-change-stream.ts';
import { useComputerUpdateStream } from './use-computer-update-stream.ts';
import { useDecisionChangedStream } from './use-decision-changed-stream.ts';
import { useImageGenerationStream } from './use-image-generation-stream.ts';
import { useInvitationUpdateStream } from './use-invitation-update-stream.ts';
import { useIssueCommentedStream } from './use-issue-commented-stream.ts';
import { useIssueCreatedStream } from './use-issue-created-stream.ts';
import { useIssueSubscriptionStream } from './use-issue-subscription-stream.ts';
import { useIssueUpdatedStream } from './use-issue-updated-stream.ts';
import { useMcpUpdateStream } from './use-mcp-update-stream.ts';
import { useMemberUpdateStream } from './use-member-update-stream.ts';
import { useMessageCreatedStream } from './use-message-created-stream.ts';
import { useMessageReactionStream } from './use-message-reaction-stream.ts';
import { useModelConnectionsStream } from './use-model-connections-stream.ts';
import { useProjectUpdateStream } from './use-project-update-stream.ts';
import { useReminderStream } from './use-reminder-stream.ts';
import { useRepoUpdateStream } from './use-repo-update-stream.ts';
import { useServerUpdateStream } from './use-server-update-stream.ts';
import { useTaskCreatedStream } from './use-task-created-stream.ts';
import { useTaskFollowStream } from './use-task-follow-stream.ts';
import { useTaskLabelStream } from './use-task-label-stream.ts';
import { useTaskUpdatedStream } from './use-task-updated-stream.ts';

installRealtimeTestDom();

const serverId = 'srv_one';
const server = { id: serverId, slug: 'one' };
const agent = { agentId: 'agt_one', serverId };
const message = { chatId: 'cht_one', messageId: 'msg_one', serverId };
const task = { serverId, taskId: 'tsk_one' };
const issue = { issueId: 'iss_one', serverId };
const viewerUserId = 'usr_one';

const streams: [string, () => void, ...object[]][] = [
    ['agent.onActivity', () => void useCurrentAgentActivity(serverId), agent],
    ['agent.onContextUpdated', () => useAgentContextStream(serverId), agent],
    [
        'agent.onLifecycle',
        () => void useAgentLifecycleEvents(serverId),
        { ...agent, chatId: null, phase: 'working' },
        { ...agent, chatId: null, outcome: 'completed', phase: 'settled' },
    ],
    ['agent.onUpdated', () => useAgentUpdateStream(server), agent],
    [
        'artifact.onUpdated',
        () => useArtifactUpdateStream(serverId),
        { artifactId: 'art_one', serverId },
    ],
    [
        'chat.onLifecycle',
        () => useChatLifecycleStream(serverId),
        { ...message, action: 'updated' },
        { ...message, action: 'deleted' },
    ],
    [
        'chat.onMessageCreated',
        () => useMessageCreatedStream(serverId),
        { ...message, sequence: 2 },
        { ...message, sequence: 3, taskId: task.taskId },
    ],
    ['chat.onMessageReactionUpdated', () => useMessageReactionStream(serverId), message],
    [
        'chat.onRead',
        () => useChatReadStream(serverId),
        { ...message, sequence: 1 },
        { ...message, sequence: 1, taskId: task.taskId },
    ],
    ['claim.onChanged', () => useClaimChangeStream(serverId), message],
    [
        'computer.onUpdated',
        () => useComputerUpdateStream(server),
        { computerId: 'cmp_one', serverId },
    ],
    [
        'decision.onChanged',
        () => useDecisionChangedStream(serverId),
        { ...message, addresseeUserId: viewerUserId },
    ],
    ['imageGeneration.onUpdated', () => useImageGenerationStream(serverId), message],
    ['invitation.onUpdated', () => useInvitationUpdateStream(serverId), { serverId }],
    ['issue.onCommented', () => useIssueCommentedStream(serverId), issue],
    ['issue.onCreated', () => useIssueCreatedStream(serverId), issue],
    ['issue.onSubscriptionUpdated', () => useIssueSubscriptionStream(serverId), issue],
    [
        'issue.onUpdated',
        () => useIssueUpdatedStream(serverId),
        { ...issue, decisionLinkChanged: true },
    ],
    ['mcp.onUpdated', () => useMcpUpdateStream(serverId), { serverId }],
    ['member.onUpdated', () => useMemberUpdateStream(server), { memberId: viewerUserId, serverId }],
    ['modelConnections.onUpdated', () => useModelConnectionsStream(serverId), { serverId }],
    ['project.onUpdated', () => useProjectUpdateStream(serverId), { serverId }],
    [
        'reminder.onUpdated',
        () => useReminderStream(serverId),
        { ownerAgentId: agent.agentId, reminderId: 'rem_one', serverId },
    ],
    ['repo.onUpdated', () => useRepoUpdateStream(serverId), { serverId }],
    ['server.onUpdated', () => useServerUpdateStream(server), { serverId }],
    ['task.onCreated', () => useTaskCreatedStream(serverId), task],
    ['task.onFollowUpdated', () => useTaskFollowStream(serverId), task],
    [
        'task.onUpdated',
        () => useTaskUpdatedStream(serverId),
        { ...task, pullRequest: { number: 1, owner: 'haus', repo: 'app' } },
    ],
    ['taskLabel.onUpdated', () => useTaskLabelStream(serverId), { serverId }],
];

function openCache() {
    const harness = createRealtimeHarness((path) =>
        path === 'member.list' ? { members: [], viewerUserId } : []
    );
    const seeds: [readonly unknown[], unknown][] = [
        [
            getQueryKey(hausTrpc.task.get, task, 'query'),
            { id: task.taskId, origin: { chatId: message.chatId, messageId: message.messageId } },
        ],
        [
            getQueryKey(hausTrpc.issue.get, issue, 'query'),
            { issue: { id: issue.issueId }, subIssues: [] },
        ],
        [getQueryKey(hausTrpc.agent.activity, { ...agent, limit: 50 }, 'query'), []],
        [getQueryKey(hausTrpc.agent.activityHistory, { ...agent, limit: 50 }, 'query'), {}],
        [getQueryKey(hausTrpc.agent.deliveryState, agent, 'query'), {}],
        [getQueryKey(hausTrpc.agent.get, agent, 'query'), { id: agent.agentId }],
        [getQueryKey(hausTrpc.agent.list, { serverId }, 'query'), []],
        [getQueryKey(hausTrpc.agent.serverTurns, { limit: 30, serverId }, 'infinite'), {}],
        [getQueryKey(hausTrpc.agent.turns, { ...agent, limit: 50 }, 'query'), {}],
        [getQueryKey(hausTrpc.stats.agentUsage, agent, 'query'), {}],
        [getQueryKey(hausTrpc.stats.live, { serverId }, 'query'), {}],
    ];
    for (const [queryKey, data] of seeds) {
        harness.queryClient.setQueryData(queryKey, data);
    }
    return harness;
}

test.each(streams)(
    '%s recovers on start every read its events refresh',
    async (path, useStream, ...events) => {
        const harness = openCache();
        const touched: string[] = [];
        harness.queryClient.getQueryCache().subscribe((entry) => {
            if (entry.type === 'updated' && entry.action.type === 'invalidate') {
                touched.push(readName(entry.query.queryKey));
            }
        });
        const taken = () => [
            ...harness.ops
                .splice(0)
                .filter((entry) => entry.op !== 'purgeChat')
                .map((entry) =>
                    entry.op === 'invalidate' ? readName(entry.queryKey) : 'transcripts'
                ),
            ...touched.splice(0),
        ];
        function Stream() {
            useStream();
            return null;
        }
        const mounted = await harness.mount(<Stream />);
        await harness.act(async () => undefined);
        taken();

        harness.start(path);
        const recovered = new Set(taken());
        for (const event of events) {
            harness.emit(path, event);
        }
        await harness.act(async () => undefined);
        const refreshed = taken();

        expect(refreshed.filter((read) => !recovered.has(read))).toEqual([]);
        await mounted.unmount();
    }
);

function readName(queryKey: readonly unknown[]) {
    return (queryKey[0] as string[]).join('.');
}
