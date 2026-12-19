import { expect, test } from 'bun:test';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    createRealtimeHarness,
    installRealtimeTestDom,
    invalidated,
    runRestarts,
} from '../../test-support/realtime-stream-harness.tsx';
import { useAgentLifecycleEvents } from '../servers/use-agent-lifecycle.ts';
import { useDecisionChangedStream } from './use-decision-changed-stream.ts';
import { useIssueUpdatedStream } from './use-issue-updated-stream.ts';

installRealtimeTestDom();

const serverId = 'srv_1';
const path = 'decision.onChanged';
const openDecisions = { input: { serverId }, path: 'decision.listOpen' };

function event(addresseeUserId: string) {
    return {
        addresseeUserId,
        change: 'closed',
        chatId: 'cht_a',
        decisionId: 'dcs_1',
        messageId: 'msg_1',
        serverId,
    };
}

test('decision.onChanged rereads the Decision Message, and the Inbox only for its addressee', async () => {
    const harness = createRealtimeHarness();
    harness.queryClient.setQueryData(getQueryKey(hausTrpc.member.list, { serverId }, 'query'), {
        members: [],
        viewerUserId: 'usr_viewer',
    });
    function Stream() {
        useDecisionChangedStream(serverId);
        return null;
    }
    const mounted = await harness.mount(<Stream />);
    harness.start(path);
    harness.ops.length = 0;

    harness.emit(path, event('usr_viewer'));
    const mine = harness.ops.splice(0);
    expect<unknown>(mine[0]).toEqual({
        op: 'noteMessageAnnotated',
        target: { chatId: 'cht_a', messageId: 'msg_1', serverId },
    });
    expect(invalidated(mine)).toEqual([openDecisions]);

    harness.emit(path, event('usr_other'));
    const theirs = harness.ops.splice(0);
    expect(theirs.map((entry) => entry.op)).toEqual(['noteMessageAnnotated']);

    harness.fail(path, 'INTERNAL_SERVER_ERROR');
    expect(runRestarts()).toBe(1);
    harness.start(path);
    const recovery = harness.ops.splice(0);
    expect<unknown>(recovery[0]).toEqual({ op: 'recoverTranscriptLists', scope: { serverId } });
    expect(invalidated(recovery)).toEqual([openDecisions]);
    await mounted.unmount();
});

test('only Issue updates that change the Decision link refresh the Inbox', async () => {
    const harness = createRealtimeHarness();
    function Stream() {
        useIssueUpdatedStream(serverId);
        return null;
    }
    const mounted = await harness.mount(<Stream />);
    const route = 'issue.onUpdated';
    harness.start(route);
    harness.ops.length = 0;
    const issue = { serverId, projectId: 'cht_a', issueId: 'iss_a', version: 1 };
    harness.emit(route, issue);
    const changes = invalidated(harness.ops.splice(0));
    expect(changes).toContainEqual({ input: { serverId }, path: 'issue.activity' });
    expect(changes).not.toContainEqual(openDecisions);
    harness.emit(route, { ...issue, decisionLinkChanged: true });
    expect(invalidated(harness.ops.splice(0))).toContainEqual(openDecisions);
    await mounted.unmount();
});

test('delivery refreshes the Inbox activity read without fetching the board', async () => {
    const harness = createRealtimeHarness();
    function Stream() {
        useAgentLifecycleEvents(serverId);
        return null;
    }
    const mounted = await harness.mount(<Stream />);
    const route = 'agent.onLifecycle';
    harness.start(route);
    harness.ops.length = 0;
    const run = {
        serverId,
        chatId: null,
        agentId: 'agt_1',
        runId: 'run_1',
        emittedAt: new Date().toISOString(),
    };
    const activity = { input: { serverId }, path: 'issue.activity' };
    harness.emit(route, { ...run, phase: 'working' });
    expect(invalidated(harness.ops.splice(0))).toEqual([activity]);
    harness.emit(route, { ...run, phase: 'reading' });
    expect(invalidated(harness.ops.splice(0))).toEqual([]);
    harness.emit(route, { ...run, chatId: 'cht_1', phase: 'settled', outcome: 'completed' });
    const settled = invalidated(harness.ops.splice(0));
    expect(settled).toContainEqual(activity);
    expect(settled.map((item) => item.path)).not.toContain('issue.list');
    await mounted.unmount();
});
