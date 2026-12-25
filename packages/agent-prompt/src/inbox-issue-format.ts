import type { AgentIssueAssignment, AgentIssueEvent, AgentIssueEventChange } from '@haus/api';
import { shortInboxId } from './inbox-header-format.ts';

export const nextTurnNoticeGuidance =
    'Their details arrive in your next turn. Keep working; the notice is not itself a request, so do not acknowledge it.';

const assignmentGuidance =
    '`haus issue show <code>` prints an Issue with its comments, and `haus issue list` is your whole queue, by priority then age. To mark your own work in progress, run `haus issue update <code> --state in_progress`.';

const crewGuidance =
    '`haus task start --issue <code>` assigns the Issue to a crew Task and moves it to `in_progress`. A note on stdin adds any missing context.';

const eventGuidance =
    '`haus issue show <code>` prints the whole Issue, and `haus issue comment <code> --reply-to <commentId>` answers a comment on it. An update that needs nothing from you needs no reply, and `haus issue unsubscribe <code>` stops an Issue you no longer need to hear.';

const askedGuidance =
    'You filed an Issue marked `asked in` for the message it names. Whoever wrote that message reads that chat, not the Issue, so an answer reaches them when you post it there with the command on its line.';

function waitGuidance(code: string) {
    return [
        `For a human choice, \`haus decision ask --issue ${code}\` links the question to the Issue and schedules a review in 24 hours. \`--until <future ISO time>\` sets another review time. Approval options include a way to decline.`,
        `For other blockers, \`haus issue wait ${code} --reason <text> --until <future ISO time>\` can include \`--dependency <code>\`. A review grants no approval.`,
    ].join(' ');
}

function pickupGuidance(code: string, channelName: string) {
    const channel = '#' + flattened(channelName);
    return [
        `${code} is an idle pickup in ${channel}. Check current ownership, linked work and approvals first.`,
        `People can follow routine progress on ${code} and its linked Task. Post in ${channel} only when others need to act or change plans. Before closing ${code}, make sure any remaining work has an owner on an open Issue. A direct request from a person takes priority at the next safe stopping point.`,
    ].join(' ');
}

/**
 * A Captain starts crew for an Issue. A Task cannot, and a session whose kind the runner could
 * not read gets no crew line rather than a recipe it may be refused.
 */
export function composeIssueAssignmentInput(
    assignments: readonly AgentIssueAssignment[],
    recipient: 'captain' | 'task' | null
) {
    const waiting = assignments.find((item) => item.canWait || item.pickup);
    const pickup = recipient === 'captain' ? assignments.find((item) => item.pickup) : null;
    return [
        `${assignments.length} ${plural(assignments.length, 'Issue')} assigned to you:`,
        ...assignments.map(
            (issue) =>
                `[Haus issue assignment ${issue.code} priority=${issue.priority} state=${issue.state}${byField(issue)}] ${flattened(issue.title)}`
        ),
        '',
        recipient === 'captain' ? `${assignmentGuidance} ${crewGuidance}` : assignmentGuidance,
        ...(waiting && recipient
            ? [waitGuidance(assignments.length === 1 ? waiting.code : '<code>')]
            : []),
        ...(pickup?.pickup ? [pickupGuidance(pickup.code, pickup.pickup.channelName)] : []),
    ].join('\n');
}

export function composeIssueEventInput(events: readonly AgentIssueEvent[]) {
    const asked = events.some((event) => event.askedIn);
    return [
        `${events.length} ${plural(events.length, 'update')} on Issues:`,
        ...events.flatMap(formatEvent),
        '',
        asked ? `${eventGuidance} ${askedGuidance}` : eventGuidance,
    ].join('\n');
}

export function formatIssueItemsNotice(total: number) {
    return `${total} ${plural(total, 'Issue update')} for you`;
}

function formatEvent(event: AgentIssueEvent) {
    const head = `[Haus issue ${changeLabel(event.code, event.change)}${byField(event)}] ${flattened(event.title)}`;
    const asked = event.askedIn ? [formatAskedIn(event.askedIn)] : [];
    if (event.change.kind !== 'commented') {
        return [head, ...asked];
    }
    const more = event.change.truncated ? ' …' : '';
    return [head, `> ${flattened(event.change.body)}${more}`, ...asked];
}

function formatAskedIn({ messageId, target }: NonNullable<AgentIssueEvent['askedIn']>) {
    const message = shortInboxId(messageId);
    const answer = target.startsWith('task:')
        ? `haus task send ${target.slice('task:'.length)}`
        : `haus message send --target "${target}" --reply-to ${message}`;
    return `  asked in ${target} msg=${message}: \`${answer}\``;
}

function changeLabel(code: string, change: AgentIssueEventChange) {
    if (change.kind === 'commented') {
        return `comment ${code} commentId=${change.commentId}${change.mentioned ? ' mentioned you' : ''}`;
    }
    if (change.kind === 'state_changed') {
        return `state ${code} ${change.from}→${change.to}`;
    }
    if (change.kind === 'dependency_resolved') {
        return `dependency ${change.dependency} resolved for ${code}`;
    }
    return `sub-issues closed ${code} total=${change.total}`;
}

function byField(item: { by: string | null }) {
    return item.by ? ` by=${item.by}` : '';
}

function plural(count: number, singular: string) {
    return count === 1 ? singular : `${singular}s`;
}

function flattened(value: string) {
    return value.replaceAll(/\s+/gu, ' ').trim();
}
