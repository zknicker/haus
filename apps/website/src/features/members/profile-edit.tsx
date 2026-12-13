import { Button, Popover } from '@heroui/react';
import * as React from 'react';
import { ProfileTextField } from './profile-text-field.tsx';

export interface ProfileDraft {
    description: string;
    displayName: string;
}

export function ProfileEdit({
    description,
    descriptionInfo,
    descriptionMaxLength,
    displayName,
    entityLabel,
    isDisabled,
    namePlaceholder,
    onSave,
}: {
    description: string;
    descriptionInfo?: React.ReactNode;
    descriptionMaxLength: number;
    displayName: string;
    entityLabel: string;
    isDisabled?: boolean;
    namePlaceholder: string;
    onSave: (draft: ProfileDraft) => Promise<void>;
}) {
    const [nameDraft, setNameDraft] = React.useState(displayName);
    const [descriptionDraft, setDescriptionDraft] = React.useState(description);
    const [open, setOpen] = React.useState(false);

    React.useEffect(() => {
        if (!open) {
            setNameDraft(displayName);
            setDescriptionDraft(description);
        }
    }, [description, displayName, open]);

    const changed = nameDraft !== displayName || descriptionDraft !== description;
    const withinLimits =
        descriptionDraft === description || descriptionDraft.trim().length <= descriptionMaxLength;
    const canSave = changed && withinLimits && nameDraft.trim().length > 0 && !isDisabled;

    const save = async () => {
        if (!canSave) {
            return;
        }

        try {
            await onSave({ description: descriptionDraft, displayName: nameDraft });
            setOpen(false);
        } catch {
            return;
        }
    };

    return (
        <Popover isOpen={open} onOpenChange={setOpen}>
            <Button isDisabled={isDisabled} size="sm" variant="secondary">
                Edit Profile
            </Button>
            <Popover.Content className="w-80" placement="bottom">
                <Popover.Dialog className="grid gap-3 p-3">
                    <Popover.Heading>{entityLabel}</Popover.Heading>
                    <ProfileTextField
                        autoFocus
                        label="Name"
                        limit={{ kind: 'hard', max: 80 }}
                        onChange={setNameDraft}
                        onSubmit={() => void save()}
                        placeholder={namePlaceholder}
                        value={nameDraft}
                    />
                    <ProfileTextField
                        info={descriptionInfo}
                        label="Description"
                        limit={{ kind: 'counted', max: descriptionMaxLength }}
                        multiline={{ rows: 3 }}
                        onChange={setDescriptionDraft}
                        placeholder="No description yet."
                        value={descriptionDraft}
                    />
                    <div className="flex justify-end gap-2">
                        <Button onPress={() => setOpen(false)} size="sm" variant="ghost">
                            Cancel
                        </Button>
                        <Button
                            isDisabled={!canSave}
                            isPending={isDisabled}
                            onPress={() => void save()}
                            size="sm"
                        >
                            Save
                        </Button>
                    </div>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}
