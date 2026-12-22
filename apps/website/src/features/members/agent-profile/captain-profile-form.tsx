import { AGENT_DESCRIPTION_MAX_LENGTH, type Agent } from '@haus/api';
import { ItemCardGroup } from '@heroui-pro/react';
import { Button, Form, Modal, Separator } from '@heroui/react';
import * as React from 'react';
import { CellError, CellFact } from '../../../components/ui/cell-row.tsx';
import { AvatarBackgrounds } from '../../../components/ui/entity-avatar.tsx';
import { HeadingField } from '../../../components/ui/heading-field.tsx';
import { useAgentIdentity } from '../../../hooks/members/use-agent-identity.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { withSavingToast } from '../../../lib/saving-toast.ts';
import { AgentColorCell, useCaptainColorDraft } from '../../agents/agent-color-cell.tsx';
import { DescriptionCell } from '../description-cell.tsx';
import { AgentActions, AgentDeleteButton } from './agent-actions-menu.tsx';
import { canRunAgentActions } from './agent-actions-model.ts';
import { formatCreatedAt, useAgentCreatorName } from './agent-creator.ts';
import { AgentHomeProjectCell } from './agent-home-project.tsx';
import { AgentMachineCell } from './agent-machine-cell.tsx';
import { AgentModelRow } from './agent-model-row.tsx';
import { CaptainAvatarEditor } from './captain-avatar-editor.tsx';
import { captainDraftKey } from './captain-drafts.ts';
import { CaptainHandle, useCaptainHandle } from './captain-handle.tsx';
import { CaptainRenameDialog } from './captain-rename-dialog.tsx';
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
    const identity = useCaptainIdentity(agent);
    const color = useCaptainColorDraft(agent);
    const voice = useCaptainVoiceDraft(server.id, agent.id, canEdit);
    const { handle, name, setName, description, setDescription } = identity;
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    const creator = useAgentCreatorName(agent);
    const [confirming, setConfirming] = React.useState(false);
    const formId = React.useId();
    const canSave =
        canEdit &&
        (identity.changed || voice.changed || color.changed) &&
        identity.valid &&
        voice.withinLimits;

    const save = () => {
        if (!canSave) {
            return;
        }
        withSavingToast(() =>
            Promise.all([
                identity.changed ? identity.save() : null,
                color.changed ? color.save() : null,
                voice.changed ? voice.save() : null,
            ])
        ).catch(() => undefined);
        onClose();
    };

    const content = (
        <>
            <Modal.Header>
                <Modal.Heading>Captain</Modal.Heading>
            </Modal.Header>
            <AvatarBackgrounds value={agent.avatarUrl ? { [agent.avatarUrl]: color.hex } : {}}>
                <Modal.Body>
                    <Form
                        className="flex flex-col gap-4"
                        id={formId}
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (identity.renaming) {
                                setConfirming(canSave);
                            } else {
                                save();
                            }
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
                                <CaptainHandle canEdit={canEdit} draft={handle} />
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
                            <AgentColorCell canEdit={canEdit} draft={color} />
                            <CellError>{color.error}</CellError>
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
            </AvatarBackgrounds>
            {canEdit ? (
                <>
                    <CaptainRenameDialog
                        agent={agent}
                        name={name.trim()}
                        handle={handle.change?.to ?? agent.handle}
                        open={confirming}
                        onOpenChange={setConfirming}
                        onConfirm={() => {
                            setConfirming(false);
                            save();
                        }}
                    />
                    <Modal.Footer>
                        {canRunAgentActions(server.role) ? (
                            <div className="me-auto">
                                <AgentDeleteButton />
                            </div>
                        ) : null}
                        <Button form={formId} isDisabled={!canSave} type="submit">
                            Save
                        </Button>
                    </Modal.Footer>
                </>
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

function useCaptainIdentity(agent: Agent) {
    const update = useAgentIdentity(agent.serverId, agent.id);
    const handle = useCaptainHandle(captainDraftKey(agent.id, 'handle'), agent.handle);
    const name = useFieldDraft(captainDraftKey(agent.id, 'name'), agent.displayName);
    const description = useFieldDraft(
        captainDraftKey(agent.id, 'description'),
        agent.description ?? ''
    );
    const fields = [name, handle.draft, description];
    const renaming = Boolean(handle.change) || name.value.trim() !== agent.displayName;
    return {
        renaming,
        changed: renaming || description.value !== (agent.description ?? ''),
        valid:
            handle.valid &&
            name.value.trim().length > 0 &&
            description.value.trim().length <= AGENT_DESCRIPTION_MAX_LENGTH,
        description: description.value,
        error: update.error ?? fields.find(({ draft }) => draft?.refusal)?.draft?.refusal,
        handle,
        name: name.value,
        save: () => {
            const saving = update.save({
                description: description.value,
                displayName: name.value,
                handleChange: handle.change,
            });
            for (const draft of fields) {
                if (draft.isEditing) {
                    void draft.commit(draft.value, () => saving);
                }
            }
            return saving;
        },
        setDescription: description.change,
        setName: name.change,
    };
}
