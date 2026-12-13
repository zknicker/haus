import type { Agent, AgentReasoningEffort } from '@haus/api';
import { ItemCardGroup } from '@heroui-pro/react';
import { Alert, Button, Form, Modal, Separator } from '@heroui/react';
import * as React from 'react';
import { CellButton, OptionCell } from '../../components/ui/cell-row.tsx';
import { HeadingField } from '../../components/ui/heading-field.tsx';
import { AvatarPicker } from '../avatars/avatar-picker.tsx';
import type { AvatarImage } from '../avatars/resize-avatar-image.ts';
import { ProjectCell } from '../chats/project-cell.tsx';
import type { AgentCreationSubmitValues, ReportedComputer } from './agent-creation-contract.ts';
import { resolveAgentCreationDefaults } from './agent-creation-defaults.ts';
import { createAgentHandle } from './agent-handle.ts';
import { AgentModelCell } from './agent-model-cell.tsx';
import { agentModelKey, agentModelOptions } from './agent-model-options.ts';
import { DescriptionCell } from './description-cell.tsx';
import { ReasoningCell, supportedReasoningEffort } from './reasoning-select.tsx';
import { SignatureEmojiCell } from './signature-emoji-field.tsx';

export type { AgentCreationSubmitValues, ReportedComputer } from './agent-creation-contract.ts';

interface AgentCreationFormProps {
    agents: readonly Agent[];
    error: { message: string } | null;
    isPending: boolean;
    onAddDevice?: () => void;
    onCreated: (agentId: string) => void;
    onSubmit: (values: AgentCreationSubmitValues) => Promise<{ agentId: string }>;
    reported: ReportedComputer[];
    serverId: string;
}

export function AgentCreationForm({
    agents,
    error,
    isPending,
    onAddDevice,
    onCreated,
    onSubmit,
    reported,
    serverId,
}: AgentCreationFormProps) {
    const defaults = React.useMemo(
        () => resolveAgentCreationDefaults(reported, agents),
        [agents, reported]
    );
    const defaultsKey = JSON.stringify(defaults);
    const initializedKey = React.useRef<string | null>(null);
    const [computerId, setComputerId] = React.useState(defaults.computerId);
    const [runtimeId, setRuntimeId] = React.useState(defaults.runtimeId);
    const [modelId, setModelId] = React.useState(defaults.modelId);
    const [reasoningEffort, setReasoningEffort] = React.useState<AgentReasoningEffort>(
        defaults.reasoningEffort
    );
    const [displayName, setDisplayName] = React.useState('');
    const [homeProjectId, setHomeProjectId] = React.useState<string | null>(null);
    const [description, setDescription] = React.useState('');
    const [signatureEmoji, setSignatureEmoji] = React.useState<string | null>(null);
    const [avatar, setAvatar] = React.useState<AvatarImage | null>(null);
    const [avatarError, setAvatarError] = React.useState<string | null>(null);
    const formId = React.useId();

    React.useEffect(() => {
        if (initializedKey.current === defaultsKey) {
            return;
        }
        initializedKey.current = defaultsKey;
        setComputerId(defaults.computerId);
        setRuntimeId(defaults.runtimeId);
        setModelId(defaults.modelId);
        setReasoningEffort(defaults.reasoningEffort);
        setDisplayName('');
        setHomeProjectId(null);
        setDescription('');
        setSignatureEmoji(null);
        setAvatar(null);
        setAvatarError(null);
    }, [defaults, defaultsKey]);

    const { computer, runtime, model, runtimes } = selectedSetup(
        reported,
        computerId,
        runtimeId,
        modelId
    );
    const name = displayName.trim();
    const canSubmit =
        [name, homeProjectId, computer, runtime, model].every(Boolean) &&
        !isPending &&
        !avatarError;
    const avatarSrc = avatar?.dataUrl ?? null;

    async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (!(canSubmit && homeProjectId && computer && runtime && model)) {
            return;
        }

        try {
            const result = await onSubmit({
                ...(avatar
                    ? {
                          avatar: {
                              bytesBase64: avatar.base64,
                              mediaType: avatar.mediaType,
                          },
                      }
                    : {}),
                computerId: computer.id,
                description: description.trim() || null,
                displayName: name,
                handle: createAgentHandle(name, agents),
                homeProjectId,
                modelId: model.id,
                reasoningEffort: supportedReasoningEffort(model, reasoningEffort),
                runtimeId: runtime.id,
                signatureEmoji,
            });
            onCreated(result.agentId);
        } catch {
            return;
        }
    }

    return (
        <>
            <Modal.Body>
                <Form className="flex flex-col gap-4" id={formId} onSubmit={handleSubmit}>
                    <div className="flex flex-col items-center gap-2">
                        <AvatarPicker
                            isFlush
                            label="avatar"
                            name={name || 'New Captain'}
                            onError={setAvatarError}
                            onSelect={setAvatar}
                            size={avatarSize}
                            src={avatarSrc}
                        />
                        <HeadingField
                            autoFocus
                            label="Name"
                            maxLength={80}
                            onChange={setDisplayName}
                            placeholder="Name"
                            value={displayName}
                        />
                    </div>
                    <ItemCardGroup variant="transparent">
                        <DescriptionCell
                            onChange={setDescription}
                            placeholder="Optional"
                            value={description}
                        />
                        <Separator />
                        <ProjectCell
                            onSelect={setHomeProjectId}
                            serverId={serverId}
                            value={homeProjectId}
                        />
                        <Separator />
                        {reported.length === 0 && onAddDevice ? (
                            <CellButton
                                label="Machine"
                                onPress={onAddDevice}
                                value="Add a device"
                            />
                        ) : (
                            <OptionCell
                                isDisabled={reported.length === 0}
                                label="Machine"
                                onChange={(nextId) => {
                                    const next = reported.find((entry) => entry.id === nextId);
                                    const firstRuntime = next?.inventory.runtimes[0];
                                    setComputerId(nextId);
                                    setRuntimeId(firstRuntime?.id ?? '');
                                    setModelId(firstRuntime?.models[0]?.id ?? '');
                                }}
                                options={reported}
                                placeholder="No devices available"
                                value={computer?.id ?? null}
                            />
                        )}
                        <Separator />
                        <AgentModelCell
                            onPick={(option) => {
                                setRuntimeId(option.runtimeId);
                                setModelId(option.model.id);
                            }}
                            options={agentModelOptions(runtimes, null)}
                            selectedKey={agentModelKey(runtime?.id ?? '', model?.id ?? '')}
                        />
                        <Separator />
                        <ReasoningCell
                            model={model}
                            onChange={setReasoningEffort}
                            value={supportedReasoningEffort(model, reasoningEffort)}
                        />
                        <Separator />
                        <SignatureEmojiCell onChange={setSignatureEmoji} value={signatureEmoji} />
                    </ItemCardGroup>
                    {avatarError || error ? (
                        <Alert status="danger">
                            <Alert.Indicator />
                            <Alert.Content>
                                <Alert.Description>
                                    {avatarError ?? error?.message}
                                </Alert.Description>
                            </Alert.Content>
                        </Alert>
                    ) : null}
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button form={formId} isDisabled={!canSubmit} isPending={isPending} type="submit">
                    Create Captain
                </Button>
            </Modal.Footer>
        </>
    );
}

const avatarSize = 84;

function selectedSetup(
    reported: ReportedComputer[],
    computerId: string | null,
    runtimeId: string | null,
    modelId: string | null
) {
    const computer = reported.find((entry) => entry.id === computerId) ?? reported[0];
    const runtimes = computer?.inventory.runtimes ?? [];
    const runtime = runtimes.find((entry) => entry.id === runtimeId) ?? runtimes[0];
    const models = runtime?.models ?? [];
    const model = models.find((entry) => entry.id === modelId) ?? models[0];
    return { computer, runtime, model, runtimes, models };
}
