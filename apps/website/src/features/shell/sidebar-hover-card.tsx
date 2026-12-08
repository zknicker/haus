import { HoverCard } from '@heroui-pro/react';
import * as React from 'react';
import {
    entityHoverDelay,
    hausThemedHoverCardClassName,
} from '../../components/ui/cursor-hover-card.tsx';
import { useCloseWhenAppLeaves } from '../../hooks/shell/use-close-when-app-leaves.ts';
import { cn } from '../../lib/utils.ts';

const sidebarGap = 8;

export function SidebarHoverCard({
    children,
    className,
    content,
    label,
    triggerClassName,
}: {
    children: React.ReactNode;
    className?: string;
    content: React.ReactNode;
    label: string;
    triggerClassName: string;
}) {
    const [open, setOpen] = React.useState(false);
    const [offset, setOffset] = React.useState(sidebarGap);
    const triggerRef = React.useRef<HTMLSpanElement>(null);
    const handleOpenChange = (next: boolean) => {
        if (next) {
            setOffset(sidebarEdgeOffset(triggerRef.current));
        }
        setOpen(next);
    };
    useCloseWhenAppLeaves(open, () => setOpen(false));
    useCloseOnPressOutsideCard(open, () => setOpen(false));

    return (
        <HoverCard
            closeDelay={entityHoverDelay.close}
            onOpenChange={handleOpenChange}
            open={open}
            openDelay={entityHoverDelay.open}
        >
            <HoverCard.Trigger className={triggerClassName} ref={triggerRef}>
                {children}
            </HoverCard.Trigger>
            <HoverCard.Content
                aria-label={label}
                className={cn(hausThemedHoverCardClassName, className)}
                offset={offset}
                placement="right top"
            >
                {content}
            </HoverCard.Content>
        </HoverCard>
    );
}

function useCloseOnPressOutsideCard(open: boolean, close: () => void) {
    const latestClose = React.useRef(close);
    React.useLayoutEffect(() => {
        latestClose.current = close;
    });
    React.useEffect(() => {
        if (!open) {
            return;
        }
        const handlePointerDown = (event: PointerEvent) => {
            if (!(event.target instanceof Element && event.target.closest('.haus-hover-card'))) {
                latestClose.current();
            }
        };
        document.addEventListener('pointerdown', handlePointerDown, true);
        return () => document.removeEventListener('pointerdown', handlePointerDown, true);
    }, [open]);
}

export function sidebarEdgeOffset(trigger: Element | null) {
    const sidebar = trigger?.closest('[data-slot="sidebar"]');
    if (!(trigger && sidebar)) {
        return sidebarGap;
    }
    const overhang = sidebar.getBoundingClientRect().right - trigger.getBoundingClientRect().right;
    return Math.max(0, overhang) + sidebarGap;
}
