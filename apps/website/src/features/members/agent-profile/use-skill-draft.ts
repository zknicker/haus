import * as React from 'react';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';

export function useSkillDraft(
    agentId: string,
    name: string,
    file: { content: string; hash: string } | undefined
) {
    const [edited, setEdited] = React.useState<{ hash: string; name: string }>();
    const hash = (edited?.name === name ? edited.hash : file?.hash) ?? '';
    const draft = useFieldDraft(`skill:${agentId}:${name}:${hash}`, file?.content ?? '');
    return {
        change: (text: string) => {
            setEdited({ hash, name });
            draft.change(text);
        },
        discard: () => {
            draft.revert();
            setEdited(undefined);
        },
        hash,
        value: draft.value,
    };
}
