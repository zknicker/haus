import { type Agent, type Trigger, triggerTitleMaxLength } from '@haus/api';
import { Button, FieldError, Form, Input, Label, Drawer, TextArea, TextField } from '@heroui/react';
import * as React from 'react';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { useTriggerRotate } from '../../../hooks/members/use-trigger-rotate.ts';
import { useTriggerRuns } from '../../../hooks/members/use-trigger-runs.ts';
import { useTriggerTestFire } from '../../../hooks/members/use-trigger-test-fire.ts';
import { SettingsRowError } from '../../settings/layout/settings-text.tsx';
import {
    canTestTrigger,
    refusalText,
    triggerInstructionIssue,
    triggerKindLabel,
    triggerKindOption,
    triggerTitleIssue,
} from './agent-trigger-model.ts';
import { useTriggerEdit } from './trigger-edit.ts';
import { TriggerFireHistory } from './trigger-fire-history.tsx';
import { TriggerGithubConfigGroup } from './trigger-github-config-group.tsx';
import { TriggerGithubEventEditor } from './trigger-github-event-editor.tsx';
import { TriggerManageGroup } from './trigger-manage-group.tsx';
import { useSecretWhileClosing } from './trigger-secret.ts';
import { TriggerSummaryGroup } from './trigger-summary-group.tsx';
import { type TriggerMintedSecret, TriggerWebhookCard } from './trigger-webhook-card.tsx';
import { TriggerWhenToRun } from './trigger-when-to-run.tsx';

const TRIGGER_DETAIL_FORM_ID = 'trigger-detail-form';

export function TriggerDetailPanel({
    agent,
    isOpen,
    onClose,
    onDelete,
    onRotated,
    secret,
    serverId,
    takeFocus,
    trigger,
}: {
    agent: Agent;
    isOpen: boolean;
    onClose: () => void;
    onDelete: () => void;
    onRotated: (secret: TriggerMintedSecret) => void;
    secret: TriggerMintedSecret | null;
    serverId: string;
    takeFocus: () => void;
    trigger: Trigger;
}) {
    const edit = useTriggerEdit(serverId, agent.id, trigger);
    const rotate = useTriggerRotate(serverId, agent.id);
    const testFire = useTriggerTestFire(serverId, agent.id, trigger.id);
    const runs = useTriggerRuns(serverId, trigger.id, true);
    const { instruction, title } = edit;
    const minted = useSecretWhileClosing(isOpen, secret);
    const [confirm, setConfirm] = React.useState<'delete' | 'rotate' | null>(null);

    const titleIssue = triggerTitleIssue(title.value);
    const instructionIssue = triggerInstructionIssue(instruction.value);

    return (
        <>
            <Drawer.Header>
                <Drawer.Heading>{trigger.title}</Drawer.Heading>
                <p>{`${triggerKindLabel(trigger.kind)} trigger`}</p>
            </Drawer.Header>
            <Drawer.Body>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
                    {minted ? <TriggerWebhookCard secret={minted} /> : null}
                    <Form
                        className="grid gap-6"
                        id={TRIGGER_DETAIL_FORM_ID}
                        onSubmit={(event) => {
                            event.preventDefault();
                            if (!edit.canSave) {
                                return;
                            }
                            if (!event.currentTarget.contains(document.activeElement)) {
                                takeFocus();
                            }
                            edit.save();
                        }}
                    >
                        <TextField
                            fullWidth
                            isInvalid={Boolean(titleIssue)}
                            onChange={title.change}
                            value={title.value}
                            variant="secondary"
                        >
                            <Label>Name</Label>
                            <Input maxLength={triggerTitleMaxLength} />
                            {titleIssue ? <FieldError>{titleIssue}</FieldError> : null}
                        </TextField>
                        <TextField
                            fullWidth
                            isInvalid={Boolean(instructionIssue)}
                            onChange={instruction.change}
                            value={instruction.value}
                            variant="secondary"
                        >
                            <Label>Instruction</Label>
                            <TextArea
                                placeholder={`What should ${agent.displayName} do each time it fires?`}
                                rows={4}
                            />
                            {instructionIssue ? <FieldError>{instructionIssue}</FieldError> : null}
                        </TextField>
                        <SettingsRowError>{edit.error}</SettingsRowError>
                    </Form>
                    <TriggerSummaryGroup
                        ownerName={agent.displayName}
                        serverId={serverId}
                        trigger={trigger}
                    />
                    {trigger.kind === 'webhook' ? (
                        <TriggerWhenToRun
                            kind={triggerKindOption(trigger.kind)}
                            url={trigger.url}
                        />
                    ) : null}
                    {trigger.kind === 'github' ? (
                        <>
                            <TriggerGithubConfigGroup
                                agentName={agent.displayName}
                                trigger={trigger}
                            />
                            <TriggerGithubEventEditor serverId={serverId} trigger={trigger} />
                        </>
                    ) : null}
                    <TriggerManageGroup
                        canTest={canTestTrigger(trigger)}
                        isRotating={rotate.isPending}
                        isTesting={testFire.isPending}
                        onRotate={trigger.kind === 'webhook' ? () => setConfirm('rotate') : null}
                        onTest={() => void testFire.testFire()}
                    />
                    <SettingsRowError>
                        {rotate.error ? refusalText(rotate.error.message) : null}
                    </SettingsRowError>
                    <TriggerFireHistory
                        fires={runs.data}
                        isPending={runs.isPending}
                        serverId={serverId}
                    />
                </div>
            </Drawer.Body>
            <Drawer.Footer>
                <Button onPress={() => setConfirm('delete')} type="button" variant="danger-soft">
                    Delete
                </Button>
                <Button onPress={onClose} type="button" variant="secondary">
                    Close
                </Button>
                <Button form={TRIGGER_DETAIL_FORM_ID} isDisabled={!edit.canSave} type="submit">
                    Save
                </Button>
            </Drawer.Footer>
            <ConfirmDialog
                body="The current secret stops working immediately. Anything still using it needs the new one."
                confirmLabel="Rotate Secret"
                heading={`Rotate the secret for ${trigger.title}?`}
                isOpen={confirm === 'rotate'}
                isPending={rotate.isPending}
                onConfirm={() => {
                    void rotate
                        .rotate(trigger.id)
                        .then((result) => {
                            onRotated({
                                curl: result.curl,
                                minted: 'rotated',
                                secret: result.secret,
                                triggerId: trigger.id,
                                url: result.url,
                            });
                            setConfirm(null);
                        })
                        .catch(() => setConfirm(null));
                }}
                onOpenChange={(open) => !(open || rotate.isPending) && setConfirm(null)}
            />
            <ConfirmDialog
                body="This removes the trigger immediately. Recent fire history stays in Captain history for 30 days, and messages already posted keep their provenance mark."
                confirmLabel="Delete Trigger"
                heading={`Delete ${trigger.title}?`}
                isOpen={confirm === 'delete'}
                onConfirm={() => {
                    setConfirm(null);
                    edit.discard();
                    onDelete();
                }}
                onOpenChange={(open) => !open && setConfirm(null)}
                status="danger"
            />
        </>
    );
}
