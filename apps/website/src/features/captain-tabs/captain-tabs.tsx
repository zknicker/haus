import { CloseButton, Tabs } from '@heroui/react';
import * as React from 'react';
import { CursorHoverCard } from '../../components/ui/cursor-hover-card.tsx';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { useServerContext } from '../servers/server-context.ts';
import { TaskMenu } from '../tasks/task-menu.tsx';
import { TaskPlace } from '../tasks/task-page.tsx';
import { TaskStateDisc } from '../tasks/task-state-disc.tsx';
import { taskStateOf } from '../tasks/task-state.ts';
import { type CaptainTabs as CaptainTabsState, captainTabKey } from './captain-tabs-model.ts';
import {
    closeCaptainTaskTab,
    selectCaptainChatTab,
    showCaptainTaskTab,
    useCaptainTabs,
} from './captain-tabs-store.ts';
import { CaptainTaskOpenerContext } from './captain-task-opener.ts';
import { CrewTaskHoverCardContent } from './crew-task-hover-card.tsx';

export function CaptainTabs({
    captainId,
    captainName,
    children,
}: {
    captainId: string;
    captainName: string;
    children: React.ReactNode;
}) {
    const tabs = useCaptainTabs(captainId);
    const openTask = React.useCallback(
        (shortId: string) => showCaptainTaskTab(captainId, shortId),
        [captainId]
    );
    return (
        <CaptainTaskOpenerContext value={openTask}>
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                {tabs.tasks.length > 0 ? (
                    <CaptainTabStrip captainId={captainId} captainName={captainName} tabs={tabs} />
                ) : null}
                {tabs.selected ? (
                    <TaskPlace key={tabs.selected} shortId={tabs.selected} />
                ) : (
                    children
                )}
            </div>
        </CaptainTaskOpenerContext>
    );
}

function CaptainTabStrip({
    captainId,
    captainName,
    tabs,
}: {
    captainId: string;
    captainName: string;
    tabs: CaptainTabsState;
}) {
    const { server } = useServerContext();
    return (
        <Tabs
            className="captain-tabs"
            key={tabs.tasks.join(' ')}
            onSelectionChange={(key) => selectCaptainChatTab(captainId, String(key))}
            selectedKey={tabs.selected ?? captainTabKey}
        >
            <div className="flex items-center gap-1 px-2 pt-2">
                <Tabs.ListContainer className="min-w-0 flex-1">
                    <Tabs.List aria-label={`${captainName} tabs`}>
                        <Tabs.Tab id={captainTabKey}>
                            {captainName}
                            <Tabs.Indicator />
                        </Tabs.Tab>
                        {tabs.tasks.map((shortId) => (
                            <CrewTaskTab key={shortId} serverId={server.id} shortId={shortId} />
                        ))}
                    </Tabs.List>
                </Tabs.ListContainer>
                {tabs.selected ? (
                    <SelectedTaskActions
                        captainId={captainId}
                        serverId={server.id}
                        shortId={tabs.selected}
                    />
                ) : null}
            </div>
        </Tabs>
    );
}

function CrewTaskTab({ serverId, shortId }: { serverId: string; shortId: string }) {
    const task = useTask(serverId, { shortId }).data;
    return (
        <Tabs.Tab id={shortId}>
            <CursorHoverCard
                className="w-fit max-w-72"
                content={<CrewTaskHoverCardContent serverId={serverId} shortId={shortId} />}
                triggerClassName="flex min-w-0 items-center gap-1.5"
            >
                {task ? <TaskStateDisc state={taskStateOf(task)} /> : null}
                <span className="max-w-56 truncate">{task?.title ?? 'Task'}</span>
            </CursorHoverCard>
            <Tabs.Indicator />
        </Tabs.Tab>
    );
}

function SelectedTaskActions({
    captainId,
    serverId,
    shortId,
}: {
    captainId: string;
    serverId: string;
    shortId: string;
}) {
    const task = useTask(serverId, { shortId }).data;
    return (
        <>
            {task ? <TaskMenu task={task} /> : null}
            <CloseButton
                aria-label={task ? `Close ${task.title}` : 'Close Task tab'}
                onPress={() => closeCaptainTaskTab(captainId, shortId)}
            />
        </>
    );
}
