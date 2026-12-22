import * as React from 'react';
import { useSubscriptionRestart } from '../../../hooks/realtime/use-subscription-restart.ts';
import { useTask } from '../../../hooks/tasks/use-task.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { type AgentPanelSubject, agentPanelKey } from '../agent-panel-model.ts';
import { setLiveTarget } from './live-state.ts';

export function LiveListener({
    subject,
    serverId,
}: {
    subject: AgentPanelSubject;
    serverId: string;
}) {
    const task = useTask(
        serverId,
        subject.kind === 'task' ? { shortId: subject.shortId } : undefined
    ).data;
    const agentId = subject.kind === 'captain' ? subject.agentId : task?.agentId;
    return agentId ? (
        <Activity
            agentId={agentId}
            serverId={serverId}
            panelKey={agentPanelKey(subject)}
            key={serverId + agentId}
        />
    ) : null;
}

function Activity({
    agentId,
    serverId,
    panelKey,
}: {
    agentId: string;
    serverId: string;
    panelKey: string;
}) {
    const restart = useSubscriptionRestart('browser.onLive', serverId, undefined, agentId);
    const { reset } = hausTrpc.browser.onLive.useSubscription(
        { serverId, agentId },
        {
            enabled: restart.open,
            onStarted: restart.started,
            onData: (target) => setLiveTarget(panelKey, target),
            onComplete: () => {
                setLiveTarget(panelKey, null);
                restart.completed(reset);
            },
            onError: (error) => {
                setLiveTarget(panelKey, null);
                restart.failed(error, reset);
            },
        }
    );
    React.useEffect(() => () => setLiveTarget(panelKey, null), [panelKey]);
    return null;
}
