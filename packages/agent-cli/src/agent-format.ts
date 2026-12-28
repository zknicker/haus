import {
    formatAttachmentSuffix,
    formatInboxTime,
    formatInlineReplyContext,
    formatMessageAskedIn,
    formatSenderLabel,
    indentContinuationLines,
    shortInboxId,
} from '@haus/agent-prompt';
import type { AgentCliAutomationEvent, AgentCliMessage } from './agent-api-schemas.ts';
import { AgentCliError } from './agent-error.ts';

/** An Agent-facing instant: explicit UTC, `YYYY-MM-DD HH:MM:SS UTC`. */
export function formatUtcTime(timestamp: string) {
    if (Number.isNaN(new Date(timestamp).getTime())) {
        throw new AgentCliError('INVALID_JSON_RESPONSE', `Invalid message time: ${timestamp}`);
    }
    return formatInboxTime(timestamp);
}

export function formatHistoryLine(message: AgentCliMessage) {
    const attributes = [
        `seq=${message.sequence}`,
        `msg=${message.id}`,
        `time=${formatUtcTime(message.created_at)}`,
        ...senderTimezoneField(message),
        `type=${message.sender.type}`,
        ...(message.reply_target ? [`target=${message.reply_target}`] : []),
    ];
    return `[${attributes.join(' ')}] ${formatSender(message)}: ${indentContinuationLines(message.content)}${messageSuffixes(message)}${formatInlineReplyContext(message.reply)}${askedInLine(message)}`;
}

function askedInLine({ asked_in: askedIn }: AgentCliMessage) {
    return askedIn
        ? `\n${formatMessageAskedIn({ messageId: askedIn.message_id, target: askedIn.target })}`
        : '';
}

export function formatDeliveryEnvelope(target: string, message: AgentCliMessage) {
    const attributes = [
        `target=${target}`,
        `msg=${shortMessageId(message.id)}`,
        `time=${formatUtcTime(message.created_at)}`,
        ...senderTimezoneField(message),
        `type=${message.sender.type}`,
    ];
    return `[${attributes.join(' ')}] ${formatSender(message)}: ${indentContinuationLines(message.content)}${messageSuffixes(message)}${formatInlineReplyContext(message.reply)}${askedInLine(message)}`;
}

/**
 * A bodiless inbox item served on `haus message check`: a Trigger or Reminder
 * fire, or a claim assignment. None of them has a Chat message, so the item's own
 * identity fills the envelope: `msg=` is its short id, `type=` is `trigger` or
 * `system`, and the sender is `trigger`, `reminder`, or `haus` — the exact
 * header the launch drain prints for the same item.
 */
export function formatAutomationEnvelope(event: AgentCliAutomationEvent) {
    const attributes = [
        `target=${event.target}`,
        `msg=${shortInboxId(event.id)}`,
        `time=${formatUtcTime(event.createdAt)}`,
        `type=${event.senderType}`,
    ];
    return `[${attributes.join(' ')}] ${formatSenderLabel(event.senderHandle)}: ${event.content}`;
}

export function formatSender(message: AgentCliMessage) {
    return formatSenderLabel(message.sender.handle ?? 'unknown', message.sender.description);
}

function senderTimezoneField(message: AgentCliMessage) {
    return message.sender.type === 'human' && message.sender.timezone
        ? [`sender_tz=${message.sender.timezone}`]
        : [];
}

export function shortMessageId(messageId: string) {
    return messageId.startsWith('msg_') ? messageId.slice(4, 12) : messageId;
}

function messageSuffixes(message: AgentCliMessage) {
    return `${formatAttachmentSuffix(message.attachments)}${claimSuffix(message)}${agentCreatedSuffix(message)}${decisionSuffix(message)}${formatReactionsSuffix(message.reactions)}`;
}

function decisionSuffix(message: AgentCliMessage) {
    if (message.body_kind === 'decision-reply') {
        return ' [decision answer]';
    }
    const decision = message.decision;
    if (!decision) {
        return '';
    }
    return ` [decision status=${decision.status}${decisionOutcome(decision)} to=${decision.addressee_handle ? `@${decision.addressee_handle}` : '-'}]`;
}

function decisionOutcome(decision: NonNullable<AgentCliMessage['decision']>) {
    if (decision.status === 'answered') {
        return decision.answer_option_index === null
            ? ' text'
            : ` option=${decision.answer_option_index + 1}`;
    }
    return decision.close_reason ? ` reason=${decision.close_reason}` : '';
}

const reactionActorLimit = 3;

/**
 * Reactions are visible on reads but never wake an Agent. Each emoji lists its
 * actors in arrival order, capped so a popular message stays one short line.
 */
export function formatReactionsSuffix(reactions: AgentCliMessage['reactions']) {
    const groups = (reactions ?? []).filter((reaction) => reaction.actors.length > 0);
    if (groups.length === 0) {
        return '';
    }
    const rendered = groups.map(({ actors, emoji }) => {
        const shown = actors
            .slice(0, reactionActorLimit)
            .map((actor) => `@${actor.handle ?? 'unknown'}`)
            .join(', ');
        const hidden = actors.length - reactionActorLimit;
        return `${emoji} ${shown}${hidden > 0 ? ` +${hidden} more` : ''}`;
    });
    return ` [reactions: ${rendered.join(' · ')}]`;
}

function claimSuffix(message: AgentCliMessage) {
    const claim = message.claim;
    if (!claim) {
        return '';
    }
    const assignee = claim.assignee?.handle ? ` assignee=@${claim.assignee.handle}` : '';
    return ` [claim #${claim.number} status=${claim.status}${assignee}]`;
}

function agentCreatedSuffix(message: AgentCliMessage) {
    const created = message.agent_created;
    if (!created) {
        return '';
    }
    return ` [created @${created.handle}${created.retired ? ' (retired)' : ''}]`;
}
