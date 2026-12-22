import { Button, Popover } from '@heroui/react';
import * as React from 'react';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';
import { ProfileTextField } from './profile-text-field.tsx';

export interface ProfileDraft {
    description: string;
    displayName: string;
}

export function useProfileDraft({
    description,
    displayName,
    draftKey,
    onSave,
}: ProfileDraft & {
    draftKey: string;
    onSave: (draft: ProfileDraft) => Promise<void>;
}) {
    const name = useFieldDraft(`${draftKey}:name`, displayName);
    const about = useFieldDraft(`${draftKey}:description`, description);
    const isNameChanged = name.value !== displayName;
    const isAboutChanged = about.value !== description;
    const discard = () => {
        name.revert();
        about.revert();
    };

    return {
        about,
        changed: isNameChanged || isAboutChanged,
        discard,
        error: (name.draft?.refusal ?? about.draft?.refusal)?.message,
        name,
        save: () => {
            const saving = onSave({ description: about.value, displayName: name.value });
            discard();
            if (isNameChanged) {
                void name.commit(name.value, () => saving);
            }
            if (isAboutChanged) {
                void about.commit(about.value, () => saving);
            }
        },
    };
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
    const { about, changed, discard, error, name, save } = useProfileDraft({
        description,
        displayName,
        draftKey,
        onSave,
    });
    const [open, setOpen] = React.useState(false);

    const withinLimits =
        about.value === description || about.value.trim().length <= descriptionMaxLength;
    const canSave = changed && withinLimits && name.value.trim().length > 0;

    const submit = () => {
        if (canSave) {
            save();
            setOpen(false);
        }
    };
    const change = (next: boolean) => {
        setOpen(next);
        if (!next) {
            discard();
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
                        onSubmit={submit}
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
                    <SettingsRowError>{error}</SettingsRowError>
                    <div className="flex justify-end gap-2">
                        <Button onPress={() => change(false)} size="sm" variant="ghost">
                            Cancel
                        </Button>
                        <Button isDisabled={!canSave} onPress={submit} size="sm">
                            Save
                        </Button>
                    </div>
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}
