import { TRPCClientError } from '@trpc/client';
import { readFieldDraft, writeFieldDraft } from '../../../hooks/field-drafts.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';

export function useSkillDraft(
    agentId: string,
    name: string,
    file: { content: string; hash: string } | undefined
) {
    const key = `skill:${agentId}:${name}`;
    const { draft, revert, value } = useFieldDraft(key, file?.content ?? '');
    const hash = draft?.base ?? file?.hash ?? '';
    return {
        change: (text: string) => writeFieldDraft(key, { base: draft ? draft.base : hash, text }),
        discard: revert,
        hash,
        settle: async (sent: Promise<unknown>) => {
            try {
                await sent;
                revert();
            } catch (refusal) {
                const typed = readFieldDraft(key);
                if (typed && isConflict(refusal)) {
                    writeFieldDraft(key, { text: typed.text });
                }
                throw refusal;
            }
        },
        value,
    };
}

function isConflict(refusal: unknown) {
    return refusal instanceof TRPCClientError && refusal.data?.code === 'CONFLICT';
}
