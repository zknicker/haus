import {
    type GithubTriggerView,
    type Trigger,
    type TriggerFire,
    type TriggerKind,
    type TriggerStatus,
    triggerInstructionMaxBytes,
    triggerTitleMaxLength,
} from '@haus/api';
import { formatByteSize, formatRelativeTime } from '../../../lib/format.ts';
import { githubProblemTitle } from './trigger-github-model.ts';

export function triggerRowStatus(
    trigger: { status: TriggerStatus } & (
        | { kind: 'webhook' }
        | { github: Pick<GithubTriggerView, 'problem'>; kind: 'github' }
    )
): string | null {
    if (trigger.status === 'disabled') {
        return 'Disabled';
    }
    if (trigger.kind === 'github' && trigger.github.problem) {
        return githubProblemTitle(trigger.github.problem);
    }
    return null;
}

export interface TriggerKindOption {
    description: string;
    kind: TriggerKind;
    label: string;
}

export const triggerKindOptions: readonly TriggerKindOption[] = [
    {
        description: 'An outside system POSTs to a private URL',
        kind: 'webhook',
        label: 'Webhook',
    },
    {
        description: 'Events in repositories the GitHub connection reaches',
        kind: 'github',
        label: 'GitHub',
    },
];

export function triggerKindOption(kind: TriggerKind): TriggerKindOption {
    const option = triggerKindOptions.find((candidate) => candidate.kind === kind);
    if (!option) {
        throw new Error(`Unknown trigger kind: ${kind}`);
    }
    return option;
}

const triggerKindLabels: Record<TriggerKind, string> = {
    github: 'GitHub',
    webhook: 'Webhook',
};

export function triggerKindLabel(kind: TriggerKind) {
    return triggerKindLabels[kind];
}

export function formatTriggerActivity(
    trigger: Pick<Trigger, 'fireCount' | 'lastFiredAt'>,
    now = Date.now()
) {
    if (trigger.fireCount === 0 || !trigger.lastFiredAt) {
        return 'Never fired';
    }

    const fires = trigger.fireCount === 1 ? '1 fire' : `${trigger.fireCount} fires`;
    return `Last fired ${formatRelativeTime(trigger.lastFiredAt, now)} · ${fires}`;
}

export function triggerCreatorName(trigger: Pick<Trigger, 'createdByHandle'>, ownerName: string) {
    return trigger.createdByHandle ? `@${trigger.createdByHandle}` : ownerName;
}

export function formatTriggerFireTime(fire: Pick<TriggerFire, 'receivedAt'>, timeZone: string) {
    return formatTriggerDate(fire.receivedAt, timeZone);
}

export function formatTriggerHistoryTime(value: string, timeZone: string) {
    return formatTriggerDate(value, timeZone);
}

function formatTriggerDate(value: string, timeZone: string) {
    return new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
        timeZone,
    }).format(new Date(value));
}

export function formatTriggerFireDetail(
    fire: Pick<TriggerFire, 'contentType' | 'dedupeKey' | 'payloadBytes'>
) {
    const parts = [formatByteSize(fire.payloadBytes)];
    if (fire.contentType) {
        parts.push(fire.contentType);
    }
    if (fire.dedupeKey) {
        parts.push(`key ${fire.dedupeKey}`);
    }
    return parts.join(' · ');
}

export interface TriggerDraft {
    instruction: string;
    kind: TriggerKind | null;
    title: string;
}

function byteLength(value: string) {
    return new TextEncoder().encode(value).length;
}

export function triggerTitleIssue(title: string): string | null {
    return title.trim().length > triggerTitleMaxLength
        ? `Keep the name under ${triggerTitleMaxLength} characters.`
        : null;
}

export function triggerInstructionIssue(instruction: string): string | null {
    return byteLength(instruction.trim()) > triggerInstructionMaxBytes
        ? `Keep the instruction under ${triggerInstructionMaxBytes} bytes.`
        : null;
}

export function canCreateTrigger(draft: TriggerDraft) {
    return (
        draft.title.trim().length > 0 &&
        draft.kind !== null &&
        !triggerTitleIssue(draft.title) &&
        !triggerInstructionIssue(draft.instruction)
    );
}

export interface TriggerEditPatch {
    instruction?: string | null;
    title?: string;
}

export function triggerEditPatch(
    draft: Pick<TriggerDraft, 'instruction' | 'title'>,
    trigger: Pick<Trigger, 'instruction' | 'title'>
): TriggerEditPatch | null {
    const title = draft.title.trim();
    const instruction = draft.instruction.trim();
    const patch: TriggerEditPatch = {};

    if (title.length > 0 && title !== trigger.title) {
        patch.title = title;
    }
    if (instruction !== (trigger.instruction ?? '')) {
        patch.instruction = instruction.length > 0 ? instruction : null;
    }

    return Object.keys(patch).length > 0 ? patch : null;
}

export function canSaveTriggerEdit(
    draft: Pick<TriggerDraft, 'instruction' | 'title'>,
    trigger: Pick<Trigger, 'instruction' | 'title'>
) {
    return (
        draft.title.trim().length > 0 &&
        !triggerTitleIssue(draft.title) &&
        !triggerInstructionIssue(draft.instruction) &&
        triggerEditPatch(draft, trigger) !== null
    );
}

export function canTestTrigger(trigger: Pick<Trigger, 'status'>) {
    return trigger.status === 'armed';
}

export function refusalText(message: string) {
    return message.replace(/^[a-z_]+: /u, '');
}

export type TriggerSheetState = { kind: 'create' } | { kind: 'detail'; triggerId: string };

export type TriggerSheetMode = { kind: 'create' } | { kind: 'detail'; trigger: Trigger };

export function resolveTriggerSheetMode(
    state: TriggerSheetState | null,
    triggers: readonly Trigger[]
): TriggerSheetMode | null {
    if (!state) {
        return null;
    }
    if (state.kind === 'create') {
        return state;
    }
    const trigger = triggers.find((candidate) => candidate.id === state.triggerId);
    return trigger ? { kind: 'detail', trigger } : null;
}
