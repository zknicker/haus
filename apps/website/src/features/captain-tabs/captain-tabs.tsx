import { CloseButton, Tabs } from '@heroui/react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { CursorHoverCard } from '../../components/ui/cursor-hover-card.tsx';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { useServerContext } from '../servers/server-context.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { TaskActivityGlyph } from '../tasks/task-activity-glyph.tsx';
import { TaskMenu } from '../tasks/task-menu.tsx';
import { TaskPlace } from '../tasks/task-page.tsx';
import { type CaptainTabs as CaptainTabsState, captainTabKey } from './captain-tabs-model.ts';
import {
    closeCaptainTaskTab,
    selectCaptainChatTab,
    showCaptainTaskTab,
    useCaptainTabs,
} from './captain-tabs-store.ts';
import { CaptainTaskOpenerContext } from './captain-task-opener.ts';
import { CrewTaskHoverCardContent } from './crew-task-hover-card.tsx';
import { TaskTabPrune } from './task-tab-prune.tsx';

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
            {tabs.tasks.map((shortId) => (
                <TaskTabPrune captainId={captainId} key={shortId} shortId={shortId} />
            ))}
            {tabs.tasks.length > 0 ? (
                <CaptainTabStrip captainId={captainId} captainName={captainName} tabs={tabs}>
                    {children}
                </CaptainTabStrip>
            ) : (
                children
            )}
        </CaptainTaskOpenerContext>
    );
}

function CaptainTabStrip({
    captainId,
    captainName,
    children,
    tabs,
}: {
    captainId: string;
    captainName: string;
    children: React.ReactNode;
    tabs: CaptainTabsState;
}) {
    const { server } = useServerContext();
    return (
        <Tabs
            className="captain-tabs"
            keyboardActivation="manual"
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
            <Tabs.Panel id={captainTabKey}>{children}</Tabs.Panel>
            {tabs.tasks.map((shortId) => (
                <Tabs.Panel id={shortId} key={shortId}>
                    <TaskPlace shortId={shortId} />
                </Tabs.Panel>
            ))}
        </Tabs>
    );
}

function CrewTaskTab({ serverId, shortId }: { serverId: string; shortId: string }) {
    const task = useTask(serverId, { shortId }).data;
    return (
        <Tabs.Tab id={shortId}>
            {({ isFocusVisible }) => (
                <>
                    <CursorHoverCard
                        className="w-fit max-w-72"
                        content={<CrewTaskHoverCardContent serverId={serverId} shortId={shortId} />}
                        revealed={isFocusVisible}
                        triggerClassName="flex min-w-0 items-center gap-1.5"
                    >
                        {task ? <TaskActivityGlyph task={task} /> : null}
                        <span className="max-w-56 truncate">{task?.title ?? 'Task'}</span>
                    </CursorHoverCard>
                    <Tabs.Indicator />
                </>
            )}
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
    const { server } = useServerContext();
    const navigate = useNavigate();
    const task = useTask(serverId, { shortId }).data;
    return (
        <>
            {task ? (
                <TaskMenu
                    onOpenPage={() => navigate(taskRoute(server.slug, shortId))}
                    task={task}
                />
            ) : null}
            <CloseButton
                aria-label={task ? `Close ${task.title}` : 'Close Task tab'}
                onPress={() => closeCaptainTaskTab(captainId, shortId)}
            />
        </>
    );
}
