import { createLineBreakPattern } from '@haus/api';

export function claimAssignmentEnvelope(input: {
    assignedByHandle: string | null;
    number: number;
    target: string;
    title: string;
}): string {
    const assignedBy = input.assignedByHandle ? ` assignedBy=@${input.assignedByHandle}` : '';
    const header = `[Haus claim assignment claim=#${input.number} target=${input.target}${assignedBy}]`;
    return `${header} ${envelopeTitle(input.title)}`;
}

export function claimAssignmentKey(messageId: string, version: number): string {
    return `claim-assign:${messageId}:${version}`;
}

function envelopeTitle(title: string): string {
    const flat = title.replace(createLineBreakPattern(), ' ').replaceAll(/\s+/gu, ' ').trim();
    return flat.length > 80 ? `${flat.slice(0, 77).trimEnd()}…` : flat;
}
