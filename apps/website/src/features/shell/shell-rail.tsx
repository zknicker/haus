import type * as React from 'react';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';

export function ShellRail({ bottom, top }: { bottom: React.ReactNode; top: React.ReactNode }) {
    return (
        <div className="shell-rail">
            <div className="shell-rail__group">
                <TooltipGroup placement="right">{top}</TooltipGroup>
            </div>
            <div className="shell-rail__group">
                <TooltipGroup placement="right">{bottom}</TooltipGroup>
            </div>
        </div>
    );
}

export const shellRailItemClassName = 'shell-rail__item';
