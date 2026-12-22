import type { Agent } from '@haus/api';
import { Alert, Modal } from '@heroui/react';
import type * as React from 'react';
import { useParams } from 'react-router-dom';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import { useSettingsPageOpener } from '../../hooks/shell/use-settings-opener.ts';
import { serverComputersRoute } from '../servers/server-routes.ts';
import { creatableComputers } from './agent-creation-defaults.ts';
import { AgentCreationForm, type AgentCreationSubmitValues } from './agent-creation-form.tsx';

interface AgentCreationDialogProps {
    error: { message: string } | null;
    isPending: boolean;
    onCreated: (agentId: string) => void;
    onOpenChange: (open: boolean) => void;
    onSubmit: (values: AgentCreationSubmitValues) => Promise<{ agentId: string }>;
    open: boolean;
    serverId: string;
}

export function AgentCreationDialog({
    error,
    isPending,
    onCreated,
    onOpenChange,
    onSubmit,
    open,
    serverId,
}: AgentCreationDialogProps) {
    const computers = useComputers(serverId, { enabled: open });
    const modelConnections = useModelConnections(serverId, { enabled: open }).data;
    const runnerModels = modelConnections?.runnerModels ?? [];
    const openSettingsPage = useSettingsPageOpener();
    const { slug } = useParams();
    const addDevice = slug
        ? () => {
              onOpenChange(false);
              openSettingsPage(serverComputersRoute(slug));
          }
        : undefined;
    const reported = creatableComputers(computers.data ?? [], runnerModels);

    return (
        <Modal.Backdrop isDismissable isOpen={open} onOpenChange={onOpenChange}>
            <Modal.Container scroll="inside" size="md">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Heading>New Captain</Modal.Heading>
                    </Modal.Header>
                    {computers.isPending ? (
                        <Modal.Body>
                            <div className="flex min-h-32 items-center justify-center">
                                <LoadingMark color="accent" size="lg" />
                            </div>
                        </Modal.Body>
                    ) : computers.error ? (
                        <Modal.Body>
                            <Alert status="danger">
                                <Alert.Indicator />
                                <Alert.Content>
                                    <Alert.Description>{computers.error.message}</Alert.Description>
                                </Alert.Content>
                            </Alert>
                        </Modal.Body>
                    ) : (
                        <ServerAgentCreationForm
                            error={error}
                            isPending={isPending}
                            onAddDevice={addDevice}
                            onCreated={onCreated}
                            onSubmit={onSubmit}
                            reported={reported}
                            serverId={serverId}
                        />
                    )}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function ServerAgentCreationForm({
    serverId,
    ...props
}: Omit<React.ComponentProps<typeof AgentCreationForm>, 'agents'>) {
    const agents = useAgents(serverId).data ?? noAgents;
    return <AgentCreationForm agents={agents} serverId={serverId} {...props} />;
}

const noAgents: readonly Agent[] = [];
