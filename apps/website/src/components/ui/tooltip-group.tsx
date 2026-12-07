import { Tooltip } from '@heroui/react';
import { useReducedMotion } from 'motion/react';
import * as React from 'react';
import { TooltipContext, TooltipTriggerStateContext } from 'react-aria-components';
import {
    closedTooltipGroup,
    reduceTooltipGroup,
    type TooltipGroupEntry,
    type TooltipGroupPlacement,
} from './tooltip-group-model.ts';
import { TooltipGroupSurface } from './tooltip-group-surface.tsx';

export function TooltipGroup({
    children,
    placement = 'top',
}: {
    children: React.ReactNode;
    placement?: TooltipGroupPlacement;
}) {
    const [state, dispatch] = React.useReducer(reduceTooltipGroup, closedTooltipGroup);
    const reducedMotion = useReducedMotion() === true;
    const onExited = React.useCallback(() => dispatch({ type: 'exited' }), []);
    const value = React.useMemo(
        () => ({
            hide: (id: string) => dispatch({ id, reducedMotion, type: 'hide' }),
            show: (entry: TooltipGroupEntry) => dispatch({ entry, reducedMotion, type: 'show' }),
        }),
        [reducedMotion]
    );
    return (
        <TooltipGroupContext value={value}>
            {children}
            {state.phase === 'closed' ? null : (
                <TooltipGroupSurface onExited={onExited} placement={placement} state={state} />
            )}
        </TooltipGroupContext>
    );
}

export function TooltipGroupContent({
    children,
    placement,
}: {
    children: React.ReactNode;
    placement?: TooltipGroupPlacement;
}) {
    const group = React.use(TooltipGroupContext);
    if (!group) {
        return <Tooltip.Content placement={placement}>{children}</Tooltip.Content>;
    }
    return <GroupedLabel group={group}>{children}</GroupedLabel>;
}

interface TooltipGroupValue {
    hide: (id: string) => void;
    show: (entry: TooltipGroupEntry) => void;
}

const TooltipGroupContext = React.createContext<TooltipGroupValue | null>(null);

function GroupedLabel({
    children,
    group,
}: {
    children: React.ReactNode;
    group: TooltipGroupValue;
}) {
    const state = React.use(TooltipTriggerStateContext);
    const tooltip = React.use(TooltipContext);
    const id = tooltip && 'id' in tooltip && typeof tooltip.id === 'string' ? tooltip.id : null;
    const triggerRef = tooltip && 'triggerRef' in tooltip ? tooltip.triggerRef : undefined;
    const isOpen = state?.isOpen === true;
    const close = state?.close;
    const { hide, show } = group;
    React.useLayoutEffect(() => {
        if (!(isOpen && id && triggerRef && close)) {
            return;
        }
        show({ close: () => close(true), content: children, id, triggerRef });
    }, [children, close, id, isOpen, show, triggerRef]);
    React.useLayoutEffect(() => {
        if (!(isOpen && id)) {
            return;
        }
        return () => hide(id);
    }, [hide, id, isOpen]);
    return null;
}
