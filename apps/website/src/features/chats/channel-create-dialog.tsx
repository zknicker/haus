import { availableProjectKey } from '@haus/api';
import {
    Button,
    FieldError,
    Input,
    Form,
    InputGroup,
    Label,
    Modal,
    TextField,
} from '@heroui/react';
import * as React from 'react';
import { ChannelIconBox } from '../../components/chats/channel-icon-box.tsx';
import { useProjectKeyLedger } from '../../hooks/projects/use-project-key-ledger.ts';
import { useProjects } from '../../hooks/projects/use-projects.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import type { ChannelAppearance } from './channel-appearance-fields.tsx';
import { ChannelAppearancePicker } from './channel-appearance-picker.tsx';
import { channelHandleIssue } from './channel-handle.ts';
import { normalizeProjectKey, projectKeyIssue } from './project-key.ts';

interface ChannelCreateDialogProps {
    errorMessage: string | null;
    isPending: boolean;
    onClose: () => void;
    serverId: string;
    onSubmit: (input: {
        color: string | null;
        icon: string | null;
        name: string;
        key: string;
    }) => void;
    open: boolean;
}

export function ChannelCreateDialog({ open, onClose, ...form }: ChannelCreateDialogProps) {
    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(nextOpen) => !nextOpen && onClose()}
        >
            <Modal.Container>
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    {open ? <ChannelCreateForm {...form} /> : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

type ChannelCreateFormProps = Omit<ChannelCreateDialogProps, 'onClose' | 'open'>;

function ChannelCreateForm({
    errorMessage,
    isPending,
    onSubmit,
    serverId,
}: ChannelCreateFormProps) {
    const [name, setName] = React.useState('');
    const [appearance, setAppearance] = React.useState<ChannelAppearance>({
        color: null,
        icon: null,
    });
    const trimmedName = name.trim();
    const handleIssue = channelHandleIssue(name);
    const { key, suggestion, keyIssue, override, setOverride } = useDraftProjectKey(
        serverId,
        handleIssue ? '' : trimmedName
    );
    const canSubmit = trimmedName.length > 0 && !handleIssue && !isPending && !!key && !keyIssue;

    function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault();

        if (!canSubmit) {
            return;
        }

        onSubmit({
            key,
            color: appearance.color,
            icon: appearance.icon,
            name: trimmedName,
        });
    }

    return (
        <>
            <Modal.Header>
                <Modal.Icon>
                    <ChannelIconBox color={appearance.color} icon={appearance.icon} size="modal" />
                </Modal.Icon>
                <Modal.Heading>New project</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <Form
                    className="flex flex-col gap-3"
                    id="channel-create-form"
                    onSubmit={handleSubmit}
                >
                    <div className="grid grid-cols-[minmax(0,1fr)_6rem] items-start gap-3">
                        <TextField
                            fullWidth
                            isInvalid={Boolean(handleIssue)}
                            onChange={setName}
                            value={name}
                            variant="secondary"
                        >
                            <Label>Project name</Label>
                            <InputGroup
                                className="channel-name-field"
                                fullWidth
                                variant="secondary"
                            >
                                <InputGroup.Prefix className="ps-1">
                                    <ChannelAppearancePicker
                                        appearance={appearance}
                                        isDisabled={isPending}
                                        onChange={setAppearance}
                                    />
                                </InputGroup.Prefix>
                                <InputGroup.Input autoFocus placeholder="planning" type="text" />
                            </InputGroup>
                            {handleIssue ? <FieldError>{handleIssue}</FieldError> : null}
                        </TextField>
                        <TextField
                            fullWidth
                            isInvalid={!!keyIssue}
                            isDisabled={isPending}
                            onBlur={() => {
                                if (override === '') {
                                    setOverride(null);
                                }
                            }}
                            onChange={(value) => setOverride(normalizeProjectKey(value))}
                            value={key}
                            variant="secondary"
                        >
                            <Label>Issue key</Label>
                            <Input
                                autoComplete="off"
                                placeholder={suggestion || 'PLAN'}
                                spellCheck={false}
                            />
                        </TextField>
                    </div>
                    <div className="min-h-7">
                        <ProjectKeyHint
                            serverId={serverId}
                            issueKey={keyIssue || errorMessage || handleIssue ? '' : key}
                        />
                        <SettingsRowError>{keyIssue ?? errorMessage}</SettingsRowError>
                    </div>
                </Form>
            </Modal.Body>
            <Modal.Footer>
                <Button slot="close" type="button" variant="secondary">
                    Cancel
                </Button>
                <Button
                    form="channel-create-form"
                    isDisabled={!canSubmit}
                    isPending={isPending}
                    type="submit"
                >
                    Create
                </Button>
            </Modal.Footer>
        </>
    );
}

function useDraftProjectKey(serverId: string, name: string) {
    const projects = useProjects(serverId);
    const [override, setOverride] = React.useState<string | null>(null);
    const taken = new Set(projects.data?.map((project) => project.key));
    const suggestion = name && projects.data ? availableProjectKey(name, taken) : '';
    const key = override ?? suggestion ?? '';
    const keyIssue =
        projectKeyIssue(key) ??
        (taken.has(key) ? key + ' is already in use.' : null) ??
        (projects.data ? null : projects.error?.message);

    return { key, suggestion, keyIssue, override, setOverride };
}

function ProjectKeyHint({ serverId, issueKey }: { serverId: string; issueKey: string }) {
    const ledger = useProjectKeyLedger(serverId);
    if (!ledger.data || !issueKey) {
        return null;
    }
    const next = ledger.data.find((entry) => entry.key === issueKey)?.nextNumber ?? 1;
    return (
        <p className="text-muted mt-1 text-sm" aria-live="polite">
            {next > 1
                ? `Numbering continues at ${issueKey}-${next}. This key is fixed.`
                : `Numbering starts at ${issueKey}-1.`}
        </p>
    );
}
