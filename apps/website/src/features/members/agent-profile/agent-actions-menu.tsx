import type { Agent } from '@haus/api';
import { AlertDialog, Button, Dropdown, Header, Label, Separator } from '@heroui/react';
import {
    ArrowReloadHorizontalIcon,
    Delete02Icon,
    RefreshIcon,
    SparklesIcon,
    StopCircleIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useAgentDelete } from '../../../hooks/members/use-agent-delete.ts';
import { useAgentReset } from '../../../hooks/members/use-agent-reset.ts';
import { useAgentRestart } from '../../../hooks/members/use-agent-restart.ts';
import { useAgentState } from '../../../hooks/members/use-agent-state.ts';
import { useAgentStop } from '../../../hooks/members/use-agent-stop.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { DeleteDialog } from '../../../routes/app/delete-dialog.tsx';
import {
    type AgentAction,
    disabledAgentActions,
    fullResetConfirmation,
} from './agent-actions-model.ts';

const menuIconSize = 16;

interface AgentActionsValue {
    disabledKeys: ReadonlySet<AgentAction>;
    run: (action: AgentAction) => void;
}

interface AgentActionsProps {
    agent: Agent;
    onDeleted: () => void;
    server: ServerDetail;
}

export function AgentActionsMenu({ agent, onDeleted, server }: AgentActionsProps) {
    const [fullResetOpen, setFullResetOpen] = React.useState(false);
    const [deleteOpen, setDeleteOpen] = React.useState(false);
    const reset = useAgentReset(server.id, agent.id);
    const restart = useAgentRestart(server.id, agent.id);
    const state = useAgentState(server.id, agent.id);
    const stop = useAgentStop(server.id, agent.id);
    const remove = useAgentDelete(server.id, () => {
        setDeleteOpen(false);
        onDeleted();
    });
    const disabledKeys = new Set(
        disabledAgentActions({
            isPending: remove.isPending || reset.isPending || restart.isPending || stop.isPending,
            isRunning: Boolean(state.data?.running),
        })
    );

    const run = (action: AgentAction) => {
        if (action === 'stop') {
            void stop.stop();
        } else if (action === 'restart') {
            void restart.restart();
        } else if (action === 'fresh-session') {
            reset.reset('session').catch(() => undefined);
        } else if (action === 'full-reset') {
            setFullResetOpen(true);
        } else {
            setDeleteOpen(true);
        }
    };

    return (
        <>
            <Dropdown>
                <Button variant="secondary">Actions</Button>
                <Dropdown.Popover placement="top start">
                    <Dropdown.Menu aria-label="Captain actions">
                        <AgentActionsSections disabledKeys={disabledKeys} run={run} />
                    </Dropdown.Menu>
                </Dropdown.Popover>
            </Dropdown>
            <AlertDialog.Backdrop
                isDismissable
                isOpen={fullResetOpen}
                onOpenChange={setFullResetOpen}
            >
                <AlertDialog.Container size="sm">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Icon status="danger" />
                            <AlertDialog.Heading>Full Reset?</AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            {fullResetConfirmation(agent.displayName)}
                        </AlertDialog.Body>
                        <AlertDialog.Footer>
                            <Button
                                isDisabled={reset.isPending}
                                slot="close"
                                type="button"
                                variant="secondary"
                            >
                                Cancel
                            </Button>
                            <Button
                                isPending={reset.isPending}
                                onPress={() =>
                                    reset
                                        .reset('full')
                                        .then(() => setFullResetOpen(false))
                                        .catch(() => undefined)
                                }
                                type="button"
                                variant="danger"
                            >
                                Full Reset
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                </AlertDialog.Container>
            </AlertDialog.Backdrop>
            {deleteOpen ? (
                <DeleteDialog
                    confirmation={agent.displayName}
                    description="This permanently destroys the Captain’s local workspace, skills, session state, queues, and vault when its device can be reached. Its authored collaboration history remains."
                    onConfirm={() =>
                        remove.mutate({
                            agentId: agent.id,
                            confirmation: agent.displayName,
                            serverId: server.id,
                        })
                    }
                    onOpenChange={(open) => !open && setDeleteOpen(false)}
                    pending={remove.isPending}
                    title="Delete Captain"
                />
            ) : null}
        </>
    );
}

export function AgentActionsSections(actions: AgentActionsValue) {
    const item = (action: AgentAction) => ({
        id: action,
        isDisabled: actions.disabledKeys.has(action),
        onAction: () => actions.run(action),
    });
    return (
        <>
            <Dropdown.Section>
                <Header>Session</Header>
                <Dropdown.Item {...item('stop')} textValue="Stop">
                    <Icon aria-hidden="true" icon={StopCircleIcon} size={menuIconSize} />
                    <Label>Stop</Label>
                </Dropdown.Item>
                <Dropdown.Item {...item('restart')} textValue="Restart">
                    <Icon aria-hidden="true" icon={RefreshIcon} size={menuIconSize} />
                    <Label>Restart</Label>
                </Dropdown.Item>
                <Dropdown.Item {...item('fresh-session')} textValue="Start fresh session">
                    <Icon aria-hidden="true" icon={SparklesIcon} size={menuIconSize} />
                    <Label>Start fresh session</Label>
                </Dropdown.Item>
            </Dropdown.Section>
            <Separator orientation="horizontal" />
            <Dropdown.Section>
                <Dropdown.Item {...item('full-reset')} textValue="Full reset" variant="danger">
                    <Icon aria-hidden="true" icon={ArrowReloadHorizontalIcon} size={menuIconSize} />
                    <Label>Full reset</Label>
                </Dropdown.Item>
                <Dropdown.Item {...item('delete')} textValue="Delete Captain" variant="danger">
                    <Icon aria-hidden="true" icon={Delete02Icon} size={menuIconSize} />
                    <Label>Delete Captain</Label>
                </Dropdown.Item>
            </Dropdown.Section>
        </>
    );
}
