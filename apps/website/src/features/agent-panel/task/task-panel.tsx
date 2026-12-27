import { parseGithubPullRequestUrl, pullRequestNumber, type TaskDetail } from '@haus/api';
import { Tabs } from '@heroui/react';
import {
    DashboardSquare01Icon,
    GitPullRequestIcon,
    Globe02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useHoldBrowserViews } from '../../../hooks/browser/held-browser-views.ts';
import { useLocalComputerId } from '../../../hooks/repos/use-local-computer-id.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { PullRequestPage } from '../../pull-requests/pull-request-page.tsx';
import { agentPanelBodyClass } from '../agent-panel-layout.ts';
import type { AgentPanelSubject } from '../agent-panel-model.ts';
import { AgentSidePanel } from '../agent-panel.tsx';
import { LiveExpandButton } from '../live/live-dialog.tsx';
import { type AppExpansion, TaskAppView } from './task-app-view.tsx';
import { TaskOverview } from './task-overview.tsx';
import {
    taskAppPlace,
    type TaskPanelView,
    taskPanelTabId,
    taskPanelTabs,
} from './task-panel-model.ts';
import { useSettleTaskPanel, useTaskPanel } from './use-task-panel.ts';

export function TaskSidePanel({ server, task }: { server: ServerDetail; task: TaskDetail }) {
    useSettleTaskPanel(task);
    const { open, runningPorts, show, toggle, view } = useTaskPanel(task);
    const localComputerId = useLocalComputerId(server.id);
    const [expanded, setExpanded] = React.useState(false);
    const isLocal = task.computerId !== null && localComputerId === task.computerId;
    useHoldBrowserViews(isLocal ? runningPorts.map((port) => taskAppPlace(task.id, port)) : []);
    const tabs = taskPanelTabs({
        pullRequestUrls: task.pullRequests.map((reading) => reading.url),
        runningPorts,
        view,
    });
    const overview = <TaskOverview onShow={show} server={server} task={task} />;
    return (
        <AgentSidePanel
            label="Task panel"
            onToggle={toggle}
            open={open}
            server={server}
            size={view.tab === 'overview' ? 'details' : 'work'}
            subject={{ kind: 'task', shortId: task.shortId } satisfies AgentPanelSubject}
        >
            {tabs.length === 1 ? (
                <div className={agentPanelBodyClass}>{overview}</div>
            ) : (
                <Tabs
                    className="agent-panel__tabs flex min-h-0 flex-1 flex-col"
                    onSelectionChange={(key) => {
                        const next = tabs.find((tab) => taskPanelTabId(tab) === key);
                        if (next) {
                            show(next);
                        }
                    }}
                    selectedKey={taskPanelTabId(view)}
                >
                    <div className="flex items-center gap-1 px-2 pt-2">
                        <Tabs.ListContainer className="min-w-0 flex-1">
                            <Tabs.List aria-label="Task panel">
                                {tabs.map((tab) => (
                                    <Tabs.Tab
                                        aria-label={tabName(tab)}
                                        id={taskPanelTabId(tab)}
                                        key={taskPanelTabId(tab)}
                                    >
                                        <Icon
                                            aria-hidden="true"
                                            icon={tabIcons[tab.tab]}
                                            size={14}
                                        />
                                        {tabLabel(tab)}
                                        <Tabs.Indicator />
                                    </Tabs.Tab>
                                ))}
                            </Tabs.List>
                        </Tabs.ListContainer>
                        {view.tab === 'app' && !isLocal && runningPorts.includes(view.port) ? (
                            <LiveExpandButton expanded={false} onChange={setExpanded} />
                        ) : null}
                    </div>
                    {view.tab === 'overview' ? (
                        <Tabs.Panel className={agentPanelBodyClass} id="overview">
                            {overview}
                        </Tabs.Panel>
                    ) : (
                        <Tabs.Panel
                            className="@container m-0 flex min-h-0 flex-1 flex-col p-0"
                            id={taskPanelTabId(view)}
                        >
                            <TaskWorkView
                                expanded={expanded}
                                onExpandedChange={setExpanded}
                                task={task}
                                view={view}
                            />
                        </Tabs.Panel>
                    )}
                </Tabs>
            )}
        </AgentSidePanel>
    );
}

function TaskWorkView({
    task,
    view,
    ...expansion
}: AppExpansion & {
    task: TaskDetail;
    view: Exclude<TaskPanelView, { tab: 'overview' }>;
}) {
    if (view.tab === 'app') {
        return task.agentId ? (
            <TaskAppView
                app={{
                    agentId: task.agentId,
                    port: view.port,
                    serverId: task.serverId,
                    taskId: task.id,
                }}
                key={view.port}
                {...expansion}
            />
        ) : null;
    }
    const pull = parseGithubPullRequestUrl(view.url);
    return pull ? <PullRequestPage key={view.url} {...pull} /> : null;
}

const tabIcons = {
    app: Globe02Icon,
    overview: DashboardSquare01Icon,
    'pull-request': GitPullRequestIcon,
} as const satisfies Record<TaskPanelView['tab'], unknown>;

function tabLabel(view: TaskPanelView) {
    switch (view.tab) {
        case 'app':
            return `localhost:${view.port}`;
        case 'pull-request':
            return `#${pullRequestNumber(view.url)}`;
        case 'overview':
            return 'Overview';
    }
}

function tabName(view: TaskPanelView) {
    return view.tab === 'pull-request' ? `Pull request ${tabLabel(view)}` : tabLabel(view);
}
