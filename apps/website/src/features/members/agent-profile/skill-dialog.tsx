import type { Agent, AgentSkillMetadata } from '@haus/api';
import { Button, Modal, TextArea } from '@heroui/react';
import { SparklesIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useSkillDelete } from '../../../hooks/members/use-skill-delete.ts';
import { useSkillFile } from '../../../hooks/members/use-skill-file.ts';
import { useSkillSave } from '../../../hooks/members/use-skill-save.ts';
import { useHeld } from '../../../hooks/use-held.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { useInlineFailure } from '../../../lib/use-inline-failure.ts';
import { SettingsRowError } from '../../settings/layout/settings-text.tsx';
import { formatSkillName } from '../../skills/skill-name-format.ts';
import { SkillDeleteDialog } from './skill-delete-dialog.tsx';
import { useSkillDraft } from './use-skill-draft.ts';

export function SkillDialog({
    agent,
    onOpenChange,
    server,
    skill,
}: {
    agent: Agent;
    onOpenChange(open: boolean): void;
    server: ServerDetail;
    skill: AgentSkillMetadata | null;
}) {
    const shown = useHeld(skill);
    const skillName = shown?.name ?? '';
    const file = useSkillFile(server.id, agent.id, skillName, Boolean(skill));
    const update = useSkillSave(server.id, agent.id, skillName);
    const remove = useSkillDelete(server.id, agent.id, skillName);
    const draft = useSkillDraft(agent.id, skillName, file.data);
    const [confirmDelete, setConfirmDelete] = React.useState(false);
    const failure = useInlineFailure();
    const error = failure.error?.message ?? file.error?.message ?? null;
    const close = () => {
        failure.reset();
        onOpenChange(false);
    };
    const deleteSkill = () => {
        failure.reset();
        void remove
            .deleteSkill(draft.hash)
            .then(() => {
                draft.discard();
                close();
            }, failure.fail)
            .finally(() => setConfirmDelete(false));
    };

    return (
        <>
            <Modal.Backdrop
                isDismissable
                isOpen={Boolean(skill)}
                onOpenChange={(open) => {
                    if (!(open || update.isPending || remove.isPending)) {
                        close();
                    }
                }}
            >
                <Modal.Container scroll="inside" size="lg">
                    <Modal.Dialog>
                        <Modal.CloseTrigger />
                        <Modal.Header>
                            <Modal.Icon className="modal__icon--neutral">
                                <Icon className="size-5" icon={SparklesIcon} />
                            </Modal.Icon>
                            <Modal.Heading>
                                {shown ? formatSkillName(shown.name) : 'Captain skill'}
                            </Modal.Heading>
                            <p>Edit this Captain’s own copy of SKILL.md.</p>
                        </Modal.Header>
                        <Modal.Body>
                            <div className="grid gap-3">
                                {file.isPending ? (
                                    <p className="text-muted h-80 text-sm">Loading skill…</p>
                                ) : (
                                    <TextArea
                                        aria-label="SKILL.md content"
                                        className="h-80 resize-y font-mono"
                                        fullWidth
                                        onChange={(event) => draft.change(event.target.value)}
                                        readOnly={update.isPending}
                                        spellCheck={false}
                                        value={draft.value}
                                        variant="secondary"
                                    />
                                )}
                                {shown ? (
                                    <p className="text-muted text-sm">
                                        {`Last updated ${formatUpdatedAt(shown.modifiedAt)}. Other support files stay unchanged.`}
                                    </p>
                                ) : null}
                                <SettingsRowError>{error}</SettingsRowError>
                            </div>
                        </Modal.Body>
                        <Modal.Footer>
                            <Button
                                isDisabled={file.isPending || update.isPending || remove.isPending}
                                onPress={() => setConfirmDelete(true)}
                                type="button"
                                variant="danger-soft"
                            >
                                Delete
                            </Button>
                            <Button
                                isDisabled={update.isPending || remove.isPending}
                                onPress={draft.discard}
                                slot="close"
                                type="button"
                                variant="secondary"
                            >
                                Close
                            </Button>
                            <Button
                                isDisabled={
                                    file.isPending ||
                                    !file.data ||
                                    !isSkillDirty(draft.value, file.data.content)
                                }
                                isPending={update.isPending}
                                onPress={() => {
                                    failure.reset();
                                    void update
                                        .save(draft.value, draft.hash)
                                        .then(draft.discard, failure.fail);
                                }}
                                type="button"
                            >
                                Save
                            </Button>
                        </Modal.Footer>
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
            <SkillDeleteDialog
                isOpen={confirmDelete}
                isPending={remove.isPending}
                name={shown?.name}
                onDelete={deleteSkill}
                onOpenChange={setConfirmDelete}
            />
        </>
    );
}

export function isSkillDirty(content: string, savedContent: string) {
    return content !== savedContent;
}

function formatUpdatedAt(value: Date | string) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}
