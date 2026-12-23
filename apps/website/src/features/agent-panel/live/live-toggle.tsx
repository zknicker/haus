import { Button, Tooltip } from '@heroui/react';
import { ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { agentPanelKey, type AgentPanelSubject } from '../agent-panel-model.ts';
import { useAgentPanelState } from '../agent-panel-store.ts';
import { setLiveOpen, useLivePanel } from './live-state.ts';

export function LiveToggle({ panelKey }: { panelKey: string }) {
    const panel = useLivePanel(panelKey);
    if (!panel) {
        return null;
    }
    const { opened, target } = panel;
    const label = opened
        ? 'Hide live view'
        : target.phase === 'request'
          ? 'Take over on ' + target.name
          : 'View live on ' + target.name;
    return (
        <Tooltip>
            <Button
                aria-label={label}
                aria-pressed={opened}
                isIconOnly
                onPress={() => setLiveOpen(panelKey, !opened)}
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={ComputerIcon} size={16} />
                {target.phase === 'idle' ? null : (
                    <span
                        className={
                            target.phase === 'request'
                                ? 'bg-warning absolute right-1 bottom-1 size-1.5 rounded-full'
                                : 'bg-success absolute right-1 bottom-1 size-1.5 rounded-full'
                        }
                    />
                )}
            </Button>
            <TooltipGroupContent>{label}</TooltipGroupContent>
        </Tooltip>
    );
}

export function LiveRequest({
    subject,
    serverId,
    inPanel = false,
}: {
    subject: AgentPanelSubject | null;
    serverId: string;
    inPanel?: boolean;
}) {
    const key = subject ? agentPanelKey(subject) : '';
    const { open } = useAgentPanelState(key);
    const panel = useLivePanel(key);
    if (
        !panel ||
        panel.target.serverId !== serverId ||
        panel.opened ||
        panel.target.phase !== 'request' ||
        open !== inPanel
    ) {
        return null;
    }
    return (
        <div
            className="bg-surface mx-3 my-2 flex items-center gap-2 rounded-xl p-2 text-sm"
            role="status"
        >
            <Icon aria-hidden="true" icon={ComputerIcon} size={16} />
            <span className="flex-1">Waiting for you on {panel.target.name}</span>
            <Button onPress={() => setLiveOpen(panel.key, true)} size="sm">
                Open Live
            </Button>
        </div>
    );
}
