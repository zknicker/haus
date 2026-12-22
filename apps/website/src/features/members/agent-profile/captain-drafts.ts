import { dropFieldDraft } from '../../../hooks/field-drafts.ts';

const fields = ['name', 'handle', 'description', 'style'] as const;

export function captainDraftKey(agentId: string, field: (typeof fields)[number]) {
    return `agent:${agentId}:profile:${field}`;
}

export function dropCaptainDrafts(agentId: string) {
    for (const field of fields) {
        dropFieldDraft(captainDraftKey(agentId, field));
    }
}
