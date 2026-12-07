import { Tooltip } from '@heroui/react';
import type * as React from 'react';
import { TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';

/**
 * Tooltip for the message actions bar. The bar hides the instant the pointer
 * leaves its row, so its tooltips close with it instead of lingering on the
 * stock close delay. Inside the bar's `TooltipGroup` one label glides between
 * the actions. The trigger wrapper is structure, not a control: the button
 * inside is the one tab stop, and its focus still opens the label.
 */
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
