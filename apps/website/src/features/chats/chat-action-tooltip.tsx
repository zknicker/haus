import { Tooltip } from '@heroui/react';
import type * as React from 'react';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';

export function ActionTooltip({ children, label }: { children: React.ReactNode; label: string }) {
    return (
        <Tooltip closeDelay={0}>
            <Tooltip.Trigger className="flex" role="presentation" tabIndex={-1}>
                {children}
            </Tooltip.Trigger>
            <TooltipGroupContent>{label}</TooltipGroupContent>
        </Tooltip>
    );
}
