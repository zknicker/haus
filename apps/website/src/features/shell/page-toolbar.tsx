import { Button, Kbd, Tooltip } from '@heroui/react';
import type * as React from 'react';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import { cn } from '../../lib/utils.ts';

export const pageToolbarClassName = 'page-toolbar';

export function PageToolbar({
    children,
    className,
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return (
        <header className={cn(pageToolbarClassName, 'flex shrink-0 items-center', className)}>
            {children}
        </header>
    );
}

export function PageToolbarButton({
    icon,
    label,
    shortcut,
    isDisabled,
    onPress,
}: {
    icon: React.ReactNode;
    label: string;
    shortcut?: string;
    isDisabled?: boolean;
    onPress: () => void;
}) {
    return (
        <Tooltip>
            <Button
                aria-label={label}
                isDisabled={isDisabled}
                isIconOnly
                onPress={onPress}
                size="sm"
                variant="ghost"
            >
                {icon}
            </Button>
            <TooltipGroupContent placement="top">
                {label}
                {shortcut ? <Kbd>{shortcut}</Kbd> : null}
            </TooltipGroupContent>
        </Tooltip>
    );
}
