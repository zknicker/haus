import { Button, Toolbar, Tooltip } from '@heroui/react';
import { Cancel01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup, TooltipGroupContent } from '../../components/ui/tooltip-group.tsx';
import type { ArtifactAction, SelectionActionId } from './artifact-actions.ts';

export function ArtifactSelectionBar({
    actions,
    onClear,
    onRun,
    summary,
}: {
    actions: readonly ArtifactAction<SelectionActionId>[];
    onClear: () => void;
    onRun: (id: SelectionActionId) => void;
    summary: string;
}) {
    return (
        <TooltipGroup>
            <Toolbar aria-label="Selected items">
                <span
                    aria-live="polite"
                    className="text-muted text-sm whitespace-nowrap tabular-nums"
                >
                    {summary}
                </span>
                {actions.map((action) => (
                    <Tooltip closeDelay={0} delay={600} key={action.id}>
                        <Button
                            aria-label={action.label}
                            onPress={() => onRun(action.id)}
                            size="sm"
                            variant={action.danger ? 'danger-soft' : 'ghost'}
                        >
                            <Icon aria-hidden="true" icon={action.icon} size={16} />
                            <span className="hidden @min-[58rem]/band:inline">{action.label}</span>
                        </Button>
                        <TooltipGroupContent>{action.label}</TooltipGroupContent>
                    </Tooltip>
                ))}
                <Tooltip closeDelay={0} delay={600}>
                    <Button
                        aria-label="Clear selection"
                        isIconOnly
                        onPress={onClear}
                        size="sm"
                        variant="ghost"
                    >
                        <Icon aria-hidden="true" icon={Cancel01Icon} size={16} />
                    </Button>
                    <TooltipGroupContent>Clear selection</TooltipGroupContent>
                </Tooltip>
            </Toolbar>
        </TooltipGroup>
    );
}
