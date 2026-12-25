import { describe, expect, test } from 'bun:test';
import { MemoryRouter } from 'react-router-dom';
import { AgentActivityProvider } from '../../hooks/agents/use-current-agent-activity.tsx';
import { useMemberUpdateStream } from '../../hooks/realtime/use-member-update-stream.ts';
import { useServerUpdateStream } from '../../hooks/realtime/use-server-update-stream.ts';
import { useChatCompositions } from '../../hooks/servers/use-chat-compositions.ts';
import { useChatEngagement } from '../../hooks/servers/use-chat-engagement.ts';
import { useChatMessage } from '../../hooks/servers/use-chat-message.ts';
import { useChatThoughtListener } from '../../hooks/servers/use-chat-thought-listener.ts';
import {
    createRealtimeHarness,
    installRealtimeTestDom,
    invalidated,
} from '../../test-support/realtime-stream-harness.tsx';
import { AgentLifecycleProvider } from './agent-lifecycle.tsx';
import { KeptChatViews } from './chat/kept-chat-views.tsx';
import { ServerRealtimeListeners } from './server-realtime-listeners.tsx';

installRealtimeTestDom();

const servers = [
    { id: 'srv_a', slug: 'a-room' },
    { id: 'srv_b', slug: 'b-room' },
    { id: 'srv_c', slug: 'c-room' },
];

function answer(path: string) {
    switch (path) {
        case 'server.list':
            return servers;
        case 'server.bySlug':
            return servers[0];
        case 'member.list':
            return { members: [], viewerUserId: 'usr_viewer' };
        case 'chat.engagements':
            return { engagements: [] };
        case 'agent.activeActivity':
            return { activities: [] };
        case 'chat.message':
            return { message: null, tasks: [] };
        default:
            return [];
    }
}

function EveryServerStreams({ server }: { server: (typeof servers)[number] }) {
    useServerUpdateStream(server);
    useMemberUpdateStream(server);
    return null;
}

function ChatView({ chatId }: { chatId: string }) {
    useChatEngagement('srv_a', chatId);
    useChatThoughtListener('srv_a', chatId, () => undefined);
    useChatCompositions('srv_a', chatId);
    useChatMessage('srv_a', chatId, `msg_${chatId}`);
    return null;
}

function Shell({ chatId, role }: { chatId: string; role: 'admin' | 'member' }) {
    return (
        <MemoryRouter initialEntries={['/s/a-room']}>
            {servers.map((server) => (
                <EveryServerStreams key={server.id} server={server} />
            ))}
            <ServerRealtimeListeners server={{ ...servers[0], role }} />
            <AgentLifecycleProvider serverId="srv_a">
                <AgentActivityProvider serverId="srv_a">
                    <KeptChatViews
                        chatId={chatId}
                        renderChat={(id) => <ChatView chatId={id} />}
                        serverId="srv_a"
                    />
                </AgentActivityProvider>
            </AgentLifecycleProvider>
        </MemoryRouter>
    );
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

function expectedStreams(role: 'admin' | 'member') {
    const perServer = ['member.onUpdated', 'server.onUpdated'];
    const active = [
        'agent.onContextUpdated',
        'agent.onUpdated',
        'artifact.onUpdated',
        'chat.onLifecycle',
        'chat.onMessageCreated',
        'chat.onMessageReactionUpdated',
        'chat.onRead',
        'computer.onUpdated',
        'decision.onChanged',
        'devServer.onChanged',
        'imageGeneration.onUpdated',
        'issue.onCommented',
        'issue.onCreated',
        'issue.onSubscriptionUpdated',
        'issue.onUpdated',
        'mcp.onUpdated',
        'modelConnections.onUpdated',
        'project.onUpdated',
        'repo.onUpdated',
        'claim.onChanged',
        'task.onCreated',
        'task.onFollowUpdated',
        'task.onTurnSettled',
        'task.onUpdated',
        'taskCheckout.onChanged',
        'taskLabel.onUpdated',
    ];
    const operator = role === 'admin' ? ['invitation.onUpdated', 'reminder.onUpdated'] : [];
    const agentStreams = ['agent.onActivity', 'agent.onLifecycle'];
    const perChatView = ['chat.onComposition', 'chat.onEngagement', 'chat.onThought'];
    return [
        ...servers.flatMap(() => perServer),
        ...active,
        ...operator,
        ...agentStreams,
        ...perChatView,
        ...perChatView,
    ].sort();
}

describe('realtime subscription budget', () => {
    for (const [role, expected] of [
        ['member', 40],
        ['admin', 42],
    ] as const) {
        test(`three Servers, one shown and one kept Chat view, as ${role}: ${expected} streams`, async () => {
            const harness = createRealtimeHarness(answer);
            const mounted = await harness.mount(<Shell chatId="cht_kept" role={role} />);
            await flush();
            await mounted.render(<Shell chatId="cht_shown" role={role} />);
            await flush();
            await flush();

            const open = harness.openPaths();
            expect(open).toEqual(expectedStreams(role));
            expect(open).toHaveLength(expected);
            expect(open.filter((path) => path === 'server.onUpdated')).toHaveLength(3);
            expect(open.filter((path) => path === 'member.onUpdated')).toHaveLength(3);
            expect(open.filter((path) => path === 'chat.onEngagement')).toHaveLength(2);
            expect(open.includes('reminder.onUpdated')).toBe(role === 'admin');

            const entity = (chatId: string) =>
                harness.queryClient
                    .getQueryCache()
                    .getAll()
                    .find((query) => JSON.stringify(query.queryKey).includes(`msg_${chatId}`));
            expect(entity('cht_shown')?.getObserversCount()).toBe(1);
            expect(entity('cht_kept')?.getObserversCount() ?? 0).toBe(0);

            harness.ops.length = 0;
            const reads = harness.reads.length;
            for (const stream of harness.streams.filter((candidate) => !candidate.closed)) {
                await harness.act(() => stream.observer.next({ result: { type: 'started' } }));
            }
            await flush();
            expect(harness.ops.length).toBeGreaterThan(0);
            expect(
                invalidated(harness.ops).filter((entry) => entry.path === 'chat.message')
            ).toEqual([]);
            const startReads = harness.reads.slice(reads);
            expect(
                startReads.filter(
                    (path) =>
                        ![
                            'agent.activeActivity',
                            'agent.get',
                            'agent.list',
                            'chat.engagements',
                        ].includes(path)
                )
            ).toEqual([]);
            await mounted.unmount();
        });
    }
});
