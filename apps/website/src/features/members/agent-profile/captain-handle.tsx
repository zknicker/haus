import { participantHandleSchema } from '@haus/api/participant-handle';
import { Input, TextField } from '@heroui/react';
import { useState } from 'react';
import { CellError } from '../../../components/ui/cell-row.tsx';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';

export function useCaptainHandle(draftKey: string, current: string) {
    const draft = useFieldDraft(draftKey, current);
    const [from, setFrom] = useState(current);
    if (!draft.isEditing && from !== current) {
        setFrom(current);
    }
    const parsed = participantHandleSchema.safeParse(draft.value);
    const change =
        parsed.success && parsed.data !== current && parsed.data !== from
            ? { from, to: parsed.data }
            : undefined;
    return {
        change,
        draft,
        error: parsed.error?.issues[0]?.message,
        onChange: (next: string) => draft.change(next.replace(/^@/u, '')),
        valid: parsed.success,
        value: draft.value,
    };
}

export function CaptainHandle({
    canEdit,
    draft,
}: {
    canEdit: boolean;
    draft: ReturnType<typeof useCaptainHandle>;
}) {
    if (!canEdit) {
        return <p className="text-muted text-sm">@{draft.value}</p>;
    }
    return (
        <>
            <div className="text-muted flex max-w-full items-center text-sm">
                <span aria-hidden="true">@</span>
                <TextField
                    aria-label="Handle"
                    className="heading-field heading-field--handle"
                    isInvalid={!draft.valid}
                    maxLength={31}
                    onChange={draft.onChange}
                    value={draft.value}
                >
                    <Input autoCapitalize="none" autoComplete="off" spellCheck={false} />
                </TextField>
            </div>
            <CellError>{draft.error}</CellError>
            {draft.change ? (
                <p className="text-muted text-center text-sm" role="status">
                    Saving moves the Drive folder to agents/{draft.change.to}/. @{draft.change.from}{' '}
                    will stop working. Update any paths in notes and scripts.
                </p>
            ) : null}
        </>
    );
}
