import { Button, TextArea, TextField } from '@heroui/react';
import * as React from 'react';
import { useFieldDraft } from '../../hooks/use-field-draft.ts';
import { SettingsRowError } from '../settings/layout/settings-text.tsx';

export function useDescriptionEditor({
    draftKey,
    save,
    saved,
}: {
    draftKey: string;
    save: (description: string) => Promise<unknown>;
    saved: string;
}) {
    const { change, commit, draft, isEditing, revert, value } = useFieldDraft(draftKey, saved);
    const [isInUse, setIsInUse] = React.useState(false);
    const using = (act: () => void) => () => {
        setIsInUse(true);
        act();
    };
    return {
        editor: {
            autoFocus: isInUse,
            error: draft?.refusal?.message,
            onCancel: using(revert),
            onChange: change,
            onSave: using(() =>
                value === saved ? revert() : void commit(value, () => save(value))
            ),
            value,
        },
        isEditing,
        opener: { autoFocus: isInUse, onPress: using(() => change(saved)) },
    };
}

export function DescriptionEditor({
    autoFocus,
    error,
    maxLength,
    onCancel,
    onChange,
    onSave,
    value,
}: ReturnType<typeof useDescriptionEditor>['editor'] & { maxLength: number }) {
    return (
        <div className="flex flex-col gap-2">
            <TextField aria-label="Description" fullWidth onChange={onChange} value={value}>
                <TextArea autoFocus={autoFocus} maxLength={maxLength} rows={6} />
            </TextField>
            <SettingsRowError>{error}</SettingsRowError>
            <div className="flex items-center gap-2">
                <Button onPress={onSave} size="sm">
                    Save
                </Button>
                <Button onPress={onCancel} size="sm" variant="ghost">
                    Cancel
                </Button>
            </div>
        </div>
    );
}
