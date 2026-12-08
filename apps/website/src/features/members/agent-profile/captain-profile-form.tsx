import { AGENT_DESCRIPTION_MAX_LENGTH, type Agent } from '@haus/api';
import { ItemCardGroup } from '@heroui-pro/react';
import { Button, Form, Modal, Separator } from '@heroui/react';
import * as React from 'react';
import { CellError, CellFact } from '../../../components/ui/cell-row.tsx';
import { HeadingField } from '../../../components/ui/heading-field.tsx';
import { useAgentIdentity } from '../../../hooks/members/use-agent-identity.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { withSavingToast } from '../../../lib/saving-toast.ts';
import { AgentColorCell } from '../../agents/agent-color-cell.tsx';
import { DescriptionCell } from '../description-cell.tsx';
import { AgentActions, AgentDeleteButton } from './agent-actions-menu.tsx';
import { canRunAgentActions } from './agent-actions-model.ts';
import { formatCreatedAt, useAgentCreatorName } from './agent-creator.ts';
import { AgentHomeProjectCell } from './agent-home-project.tsx';
import { AgentMachineCell } from './agent-machine-cell.tsx';
import { AgentModelRow } from './agent-model-row.tsx';
import { CaptainAvatarEditor } from './captain-avatar-editor.tsx';
import { CaptainVoiceCells, useCaptainVoiceDraft } from './captain-voice.tsx';

const avatarSize = 84;

export function CaptainProfileForm({
    agent,
    onClose,
    onDeleted,
    server,
}: {
    agent: Agent;
    onClose: () => void;
    onDeleted: () => void;
    server: ServerDetail;
}) {
    const canEdit = server.role === 'owner' || server.role === 'admin';
    const identity = useAgentIdentity(server.id, agent.id);
    const voice = useCaptainVoiceDraft(server.id, agent.id, canEdit);
    const [name, setName] = React.useState(agent.displayName);
    const [description, setDescription] = React.useState(agent.description ?? '');
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    const creator = useAgentCreatorName(agent);
    const formId = React.useId();
    const identityChanged = name !== agent.displayName || description !== (agent.description ?? '');
    const isPending = identity.isPending || voice.isPending;
    const canSave =
        canEdit &&
        (identityChanged || voice.changed) &&
        name.trim().length > 0 &&
        description.trim().length <= AGENT_DESCRIPTION_MAX_LENGTH &&
        voice.withinLimits &&
        !isPending;

    const save = () => {
        if (!canSave) {
            return;
        }
        withSavingToast(() =>
            Promise.all([
                identityChanged ? identity.save({ description, displayName: name }) : null,
                voice.changed ? voice.save() : null,
            ])
        )
            .then(onClose)
            .catch(() => undefined);
    };

    const content = (
        <>
            <Modal.Header>
                <Modal.Heading>Captain</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <Form
                    className="flex flex-col gap-4"
                    id={formId}
                    onSubmit={(event) => {
                        event.preventDefault();
                        save();
                    }}
                >
                    <div className="flex flex-col items-center gap-2">
                        <CaptainAvatarEditor
                            agent={agent}
                            canEdit={canEdit}
                            onError={setAvatarError}
                            server={server}
                            size={avatarSize}
                        />
                        <div className="flex w-full flex-col items-center">
                            <HeadingField
                                isReadOnly={!canEdit}
                                label="Name"
                                maxLength={80}
                                onChange={setName}
                                placeholder="Name"
                                value={name}
                            />
                            <p className="text-muted text-sm">@{agent.handle}</p>
                        </div>
                        {avatarError ? (
                            <p className="text-danger text-sm" role="alert">
                                {avatarError}
                            </p>
                        ) : null}
                    </div>
                    <ItemCardGroup variant="transparent">
                        <DescriptionCell
                            isReadOnly={!canEdit}
                            onChange={setDescription}
                            placeholder="No description yet"
                            value={description}
                        />
                        <CellError>{identity.error?.message}</CellError>
                        <CaptainVoiceCells draft={voice} />
                        <Separator />
                        <AgentColorCell agent={agent} canEdit={canEdit} />
                        <Separator />
                        <AgentHomeProjectCell agent={agent} canEdit={canEdit} />
                        <Separator />
                        <AgentMachineCell agent={agent} canEdit={canEdit} />
                        <Separator />
                        <AgentModelRow agent={agent} canEdit={canEdit} />
                        <Separator />
                        <CellFact label="Created">
                            {formatCreatedAt(agent.createdAt, creator)}
                        </CellFact>
                    </ItemCardGroup>
                </Form>
            </Modal.Body>
            {canEdit ? (
                <Modal.Footer>
                    {canRunAgentActions(server.role) ? (
                        <div className="me-auto">
                            <AgentDeleteButton />
                        </div>
                    ) : null}
                    <Button form={formId} isDisabled={!canSave} isPending={isPending} type="submit">
                        Save
                    </Button>
                </Modal.Footer>
            ) : null}
        </>
    );

    return canRunAgentActions(server.role) ? (
        <AgentActions agent={agent} onDeleted={onDeleted} server={server}>
            {content}
        </AgentActions>
    ) : (
        content
    );
}
