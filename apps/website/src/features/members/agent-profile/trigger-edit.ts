import type { Trigger } from '@haus/api';
import { useTriggerUpdate } from '../../../hooks/members/use-trigger-update.ts';
import { useFieldDraft } from '../../../hooks/use-field-draft.ts';
import { savedOrThrow } from '../../../lib/instant-write.ts';
import { canSaveTriggerEdit, refusalText, triggerEditPatch } from './agent-trigger-model.ts';

export function useTriggerEdit(serverId: string, agentId: string, trigger: Trigger) {
    const { error, update } = useTriggerUpdate(serverId, agentId);
    const title = useFieldDraft(`trigger:${trigger.id}:title`, trigger.title);
    const instruction = useFieldDraft(
        `trigger:${trigger.id}:instruction`,
        trigger.instruction ?? ''
    );
    const draft = { instruction: instruction.value, title: title.value };
    const patch = canSaveTriggerEdit(draft, trigger) ? triggerEditPatch(draft, trigger) : null;
    const refusal = error ?? title.draft?.refusal ?? instruction.draft?.refusal;

    return {
        canSave: patch !== null,
        discard: () => {
            title.revert();
            instruction.revert();
        },
        error: refusal ? refusalText(refusal.message) : null,
        instruction,
        save: () => {
            if (!patch) {
                return;
            }
            const saving = savedOrThrow(update(trigger.id, patch));
            if (patch.title === undefined) {
                title.revert();
            } else {
                void title.commit(title.value, () => saving);
            }
            if (patch.instruction === undefined) {
                instruction.revert();
            } else {
                void instruction.commit(instruction.value, () => saving);
            }
        },
        title,
    };
}
