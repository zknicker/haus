import { Button, Tooltip } from '@heroui/react';
import { Cancel01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useDesktopTabs } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { currentLocation, type TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { isTabSelected } from '../../hooks/desktop-tabs/desktop-tabs-selection.ts';
import { revealTab } from './tab-drag/tab-reveal.ts';
import { useTabDragHandlers } from './tab-drag/tab-rows-drag.tsx';
import { parseTabPage, type TabIdentity } from './tab-identity.ts';
import { useSharedArtifactTabTitle, useTabIdentity, useTaskTabTitle } from './use-tab-identity.ts';
import { TabIdentityMark } from './workspace-tab-mark.tsx';
import { WorkspaceTab, WorkspaceTabAction, WorkspaceTabLabel } from './workspace-tab.tsx';

export function PaneTab({ dragging, tabId }: { dragging: boolean; tabId: string }) {
    const tabs = useDesktopTabs();
    const tab = tabs.tab(tabId);
    if (!tab) {
        return null;
    }
    const location = currentLocation(tab);
    const page = parseTabPage(location);
    if (page.kind === 'artifact' && page.shared) {
        return (
            <SharedArtifactPaneTab
                dragging={dragging}
                location={location}
                shared={page.shared}
                tabId={tabId}
            />
        );
    }
    if (page.kind === 'task') {
        return (
            <TaskPaneTab
                dragging={dragging}
                location={location}
                shortId={page.shortId}
                tabId={tabId}
            />
        );
    }
    return <PlainPaneTab dragging={dragging} location={location} tabId={tabId} />;
}

interface PaneTabProps {
    dragging: boolean;
    location: TabLocation;
    tabId: string;
}

function PlainPaneTab(props: PaneTabProps) {
    return <PaneTabView identity={useTabIdentity(props.location)} {...props} />;
}

function SharedArtifactPaneTab({
    shared,
    ...props
}: PaneTabProps & {
    shared: Parameters<typeof useSharedArtifactTabTitle>[0];
}) {
    const artifactTitle = useSharedArtifactTabTitle(shared);
    return <PaneTabView identity={useTabIdentity(props.location, { artifactTitle })} {...props} />;
}

function TaskPaneTab({ shortId, ...props }: PaneTabProps & { shortId: string }) {
    const taskTitle = useTaskTabTitle(shortId);
    return <PaneTabView identity={useTabIdentity(props.location, { taskTitle })} {...props} />;
}

function PaneTabView({
    dragging,
    identity,
    location,
    tabId,
}: PaneTabProps & { identity: TabIdentity }) {
    const tabs = useDesktopTabs();
    const active = tabs.shownTabIds.includes(tabId);
    const selected = !active && isTabSelected(tabs.state, tabId);
    const drag = useTabDragHandlers(tabId);
    const element = React.useRef<HTMLDivElement | null>(null);
    const revealed = active && !dragging;
    React.useEffect(() => {
        if (revealed && element.current) {
            revealTab(element.current);
        }
    }, [revealed]);
    const label = identity.label;
    const button = (
        <Button
            aria-pressed={active}
            onKeyDown={(event) => {
                drag.onKeyDown(event);
                event.continuePropagation();
            }}
            onPointerDown={drag.onPointerDown}
            onPress={(event) => {
                if (event.pointerType === 'keyboard' || event.pointerType === 'virtual') {
                    tabs.select(tabId);
                }
            }}
            onPressStart={(event) => event.continuePropagation()}
            size="sm"
            variant="ghost"
        >
            <TabIdentityMark mark={identity.mark} />
            <WorkspaceTabLabel>{label}</WorkspaceTabLabel>
        </Button>
    );
    return (
        <WorkspaceTab
            action={
                <WorkspaceTabAction>
                    <Button
                        aria-label={label ? `Close ${label}` : 'Close tab'}
                        isIconOnly
                        onPress={() => tabs.close([tabId])}
                        size="sm"
                        variant="ghost"
                    >
                        <Icon aria-hidden="true" icon={Cancel01Icon} size={14} />
                    </Button>
                </WorkspaceTabAction>
            }
            active={active}
            data-dragging={dragging}
            data-selected={selected || undefined}
            data-tab-id={tabId}
            kind={parseTabPage(location).kind}
            onAuxClick={(event) => {
                if (event.button === 1) {
                    event.preventDefault();
                    tabs.close([tabId]);
                }
            }}
            ref={element}
        >
            {label ? (
                <Tooltip delay={600}>
                    {button}
                    <Tooltip.Content placement="bottom">
                        <p>{label}</p>
                        {identity.place ? (
                            <p className="text-muted text-xs">{identity.place}</p>
                        ) : null}
                    </Tooltip.Content>
                </Tooltip>
            ) : (
                button
            )}
        </WorkspaceTab>
    );
}
