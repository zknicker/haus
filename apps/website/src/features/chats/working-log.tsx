import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useViewShown, useViewShownChange } from '../../hooks/desktop-panes/view-shown.ts';
import { cn } from '../../lib/utils.ts';
import { hasErrorStatus } from '../sessions/tools/tool-ui.ts';
import { ActivityStep } from './chat-transcript-activity-step.tsx';
import {
    type ActivityItem,
    formatActiveActivitySeconds,
    formatActiveWorkGroupHeader,
    formatActivityHeader,
    formatWorkGroupHeader,
    getActivityItemKey,
    getWorkGroupIcon,
} from './chat-transcript-activity-utils.ts';
import { ThinkingSteps, ThinkingStepsContent, ThinkingStepsHeader } from './thinking-steps.tsx';
import { ToolRowHoverRoot, useToolRowHoverGroup } from './tool-row-hover.ts';
import { useStableWorkGroupLabel, WorkGroupHeaderText } from './work-group-header-text.tsx';

export function WorkingLog({
    animateEnter = false,
    chatId,
    currentSessionKey,
    defaultOpen: defaultOpenOverride,
    end,
    items,
    showDurationHeader = true,
    start,
    status,
}: {
    animateEnter?: boolean;
    chatId?: string;
    currentSessionKey?: string | null;
    defaultOpen?: boolean;
    end: string | null;
    items: ActivityItem[];
    showDurationHeader?: boolean;
    start: string | null;
    status: 'active' | 'completed';
}) {
    const isActive = status === 'active';
    const groupMode = !showDurationHeader;
    const now = useNow(isActive && start !== null, start);
    const activeSeconds = isActive ? formatActiveActivitySeconds({ now, start }) : null;
    const thinkingOnly = isThinkingOnly(items);
    const firstPendingClarificationId = findFirstPendingClarificationId(items);
    const hasPendingPrompt = Boolean(firstPendingClarificationId);
    const [open, setOpen] = React.useState(
        () =>
            defaultOpenOverride ??
            inferDefaultOpen({ groupMode, hasPendingPrompt, isActive, items, thinkingOnly })
    );
    const panelId = React.useId();

    React.useEffect(() => {
        if (groupMode) {
            if (hasPendingPrompt) {
                setOpen(true);
            }
            return;
        }

        if (isActive) {
            setOpen(true);
            return;
        }

        if (thinkingOnly) {
            setOpen(false);
        }
    }, [groupMode, hasPendingPrompt, isActive, thinkingOnly]);

    const rawGroupLabel = groupMode
        ? isActive
            ? formatActiveWorkGroupHeader(items)
            : formatWorkGroupHeader(items)
        : null;
    const groupLabel = useStableWorkGroupLabel(rawGroupLabel, groupMode && isActive);
    const groupIcon = groupMode ? getWorkGroupIcon(items) : null;
    const rowHover = useToolRowHoverGroup({
        enabled: groupMode,
        measureKey: groupMode ? `${open}:${items.length}:${groupLabel ?? ''}` : '',
    });

    return (
        <ToolRowHoverRoot value={rowHover.contextValue}>
            <ThinkingSteps
                className={cn(
                    'w-full max-w-(--chat-card-width)',
                    groupMode && 'relative -ml-2 w-[calc(100%+0.5rem)]',
                    groupMode && animateEnter && 'chat-step-enter'
                )}
                onOpenChange={setOpen}
                open={open}
            >
                <ThinkingStepsHeader
                    aria-controls={panelId}
                    className={
                        groupMode
                            ? 'text-muted hover:bg-surface-hover hover:text-muted focus-visible:bg-surface-hover focus-visible:ring-focus relative z-10 w-full py-1.5 pr-2 pl-3 text-sm font-normal transition-none outline-none focus-visible:ring-2 focus-visible:ring-inset'
                            : undefined
                    }
                    onFocus={groupMode ? rowHover.clearActiveItem : undefined}
                    onHoverStart={groupMode ? rowHover.clearActiveItem : undefined}
                    wrapperClassName={groupMode ? 'relative z-10 w-full' : undefined}
                >
                    <WorkingLogHeader
                        activeSeconds={activeSeconds}
                        end={end}
                        groupIcon={groupIcon}
                        groupLabel={groupLabel}
                        groupMode={groupMode}
                        isActive={isActive}
                        now={now}
                        start={start}
                    />
                </ThinkingStepsHeader>
                <ThinkingStepsContent
                    className={showDurationHeader ? undefined : cn('relative z-10 pt-1')}
                    id={panelId}
                    ref={groupMode ? rowHover.contentRef : undefined}
                >
                    {rowHover.hoverLayer}
                    <WorkingLogSteps
                        chatId={chatId}
                        currentSessionKey={currentSessionKey}
                        isActive={isActive}
                        items={items}
                    />
                </ThinkingStepsContent>
            </ThinkingSteps>
        </ToolRowHoverRoot>
    );
}

function WorkingLogSteps({
    chatId,
    currentSessionKey,
    isActive,
    items,
}: {
    chatId?: string;
    currentSessionKey?: string | null;
    isActive: boolean;
    items: ActivityItem[];
}) {
    return items.map((item, index) => (
        <ActivityStep
            animateEnter={isActive}
            chatId={chatId}
            currentSessionKey={currentSessionKey}
            index={index}
            isLast={index === items.length - 1}
            item={item}
            key={getActivityItemKey(item)}
        />
    ));
}

function findFirstPendingClarificationId(items: ActivityItem[]) {
    const item = items.find(
        (candidate) =>
            candidate.row.kind === 'tool' &&
            Boolean(candidate.row.clarification) &&
            !candidate.row.completedAt &&
            !hasErrorStatus(candidate.row.toolCall.status)
    );

    return item?.row.id ?? null;
}

function hasNarration(items: ActivityItem[]) {
    return items.some((item) => {
        if (item.row.kind === 'system') {
            return false;
        }

        if (item.row.kind !== 'tool') {
            return false;
        }

        const name = item.row.toolCall.name.trim().toLowerCase();
        return name === 'message' || name === 'reasoning';
    });
}

function isThinkingOnly(items: ActivityItem[]) {
    return (
        items.length > 0 &&
        items.every((item) => item.row.kind === 'system' && item.row.systemKind === 'thinking')
    );
}

function useNow(enabled: boolean, start: string | null) {
    const [now, setNow] = React.useState(() => Date.now());
    const viewShown = useViewShown();
    useViewShownChange((shown) => {
        if (shown && enabled) {
            setNow(Date.now());
        }
    });

    React.useEffect(() => {
        if (!enabled) {
            return;
        }

        const updateNow = () => {
            if (viewShown.isShown()) {
                setNow(Date.now());
            }
        };
        const startMs = start ? Date.parse(start) : Number.NaN;
        const elapsedMs = Number.isNaN(startMs) ? 0 : Math.max(0, Date.now() - startMs);
        const delayMs = Number.isNaN(startMs) ? 1000 : 1000 - (elapsedMs % 1000);
        let interval: number | undefined;

        updateNow();

        const timeout = window.setTimeout(
            () => {
                updateNow();
                interval = window.setInterval(updateNow, 1000);
            },
            Math.max(100, delayMs)
        );

        return () => {
            window.clearTimeout(timeout);

            if (interval !== undefined) {
                window.clearInterval(interval);
            }
        };
    }, [enabled, start, viewShown]);

    return now;
}

function WorkingLogHeader({
    activeSeconds,
    end,
    groupIcon,
    groupLabel,
    groupMode,
    isActive,
    now,
    start,
}: {
    activeSeconds: ReturnType<typeof formatActiveActivitySeconds>;
    end: string | null;
    groupIcon: ReturnType<typeof getWorkGroupIcon> | null;
    groupLabel: ReturnType<typeof useStableWorkGroupLabel>;
    groupMode: boolean;
    isActive: boolean;
    now: ReturnType<typeof useNow>;
    start: string | null;
}) {
    return groupMode ? (
        <span className="flex min-w-0 items-center gap-2">
            {groupIcon ? (
                <span className="-ml-1 flex size-4 shrink-0 items-center justify-center">
                    <Icon className="text-muted size-4" icon={groupIcon} strokeWidth={1.5} />
                </span>
            ) : null}
            <WorkGroupHeaderText isActive={isActive} label={groupLabel} />
        </span>
    ) : isActive && activeSeconds ? (
        <span>
            Working for{' '}
            <span className="inline-block min-w-[2.2ch] text-left tabular-nums">
                {activeSeconds}
            </span>
        </span>
    ) : (
        formatActivityHeader({ end, isActive, now, start })
    );
}

function inferDefaultOpen({
    groupMode,
    hasPendingPrompt,
    isActive,
    items,
    thinkingOnly,
}: {
    groupMode: boolean;
    hasPendingPrompt: boolean;
    isActive: boolean;
    items: ActivityItem[];
    thinkingOnly: boolean;
}) {
    return groupMode ? hasPendingPrompt : isActive || (!thinkingOnly && hasNarration(items));
}
