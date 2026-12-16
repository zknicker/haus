import { participantHandleSchema } from '@haus/api/participant-handle';
import { Input, TextField } from '@heroui/react';
import { useState } from 'react';
import { CellError } from '../../../components/ui/cell-row.tsx';

export function useCaptainHandle(current: string) {
    const [edit, setEdit] = useState<{ from: string; value: string }>();
    const value = edit?.value ?? current;
    const parsed = participantHandleSchema.safeParse(value);
    const change =
        edit && parsed.success && parsed.data !== current && parsed.data !== edit.from
            ? { from: edit.from, to: parsed.data }
            : undefined;
    return {
        change,
        error: parsed.error?.issues[0]?.message,
        onChange: (next: string) =>
            setEdit({ from: edit?.from ?? current, value: next.replace(/^@/u, '') }),
        valid: parsed.success,
        value,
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
