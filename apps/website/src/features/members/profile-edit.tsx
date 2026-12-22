import { Button, Popover } from '@heroui/react';
import * as React from 'react';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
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
    draftKey,
    entityLabel,
    namePlaceholder,
    onSave,
}: {
    description: string;
    descriptionInfo?: React.ReactNode;
    descriptionMaxLength: number;
    displayName: string;
    draftKey: string;
    entityLabel: string;
    namePlaceholder: string;
    onSave: (draft: ProfileDraft) => Promise<void>;
}) {
    const name = useFieldDraft(`${draftKey}:name`, displayName);
    const about = useFieldDraft(`${draftKey}:description`, description);
    const [open, setOpen] = React.useState(false);

    const changed = name.value !== displayName || about.value !== description;
    const withinLimits =
        about.value === description || about.value.trim().length <= descriptionMaxLength;
    const canSave = changed && withinLimits && name.value.trim().length > 0;

    const save = () => {
        if (!canSave) {
            return;
        }

        const saving = onSave({ description: about.value, displayName: name.value });
        void name.commit(name.value, () => saving);
        void about.commit(about.value, () => saving);
        setOpen(false);
    };
    const change = (next: boolean) => {
        setOpen(next);
        if (!next) {
            name.revert();
            about.revert();
        }
    };

    return (
        <Popover isOpen={open} onOpenChange={change}>
            <Button size="sm" variant="secondary">
                Edit Profile
            </Button>
            <Popover.Content className="w-80" placement="bottom">
                <Popover.Dialog className="grid gap-3 p-3">
                    <Popover.Heading>{entityLabel}</Popover.Heading>
                    <ProfileTextField
                        autoFocus
                        label="Name"
                        limit={{ kind: 'hard', max: 80 }}
                        onChange={name.change}
                        onSubmit={save}
                        placeholder={namePlaceholder}
                        value={name.value}
                    />
                    <ProfileTextField
                        info={descriptionInfo}
                        label="Description"
                        limit={{ kind: 'counted', max: descriptionMaxLength }}
                        multiline={{ rows: 3 }}
                        onChange={about.change}
                        placeholder="No description yet."
                        value={about.value}
                    />
                    <div className="flex justify-end gap-2">
                        <Button onPress={() => change(false)} size="sm" variant="ghost">
                            Cancel
                        </Button>
                        <Button isDisabled={!canSave} onPress={save} size="sm">
                            Save
                        </Button>
                    </div>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}
