import { shortInboxId } from './inbox-header-format.ts';

export interface AskedIn {
    readonly messageId: string;
    readonly target: string;
}

export function formatIssueAskedIn(askedIn: AskedIn) {
    return `  ${askedInPlace(askedIn)}: \`${answerCommand(askedIn)}\``;
}

export function formatMessageAskedIn(askedIn: AskedIn) {
    const done = isTask(askedIn.target) ? '' : ' --done';
    return `  ${askedInPlace(askedIn)}, where the person is still waiting for the finished answer: \`${answerCommand(askedIn)}${done}\``;
}

function askedInPlace({ messageId, target }: AskedIn) {
    return `asked in ${target} msg=${shortInboxId(messageId)}`;
}

function answerCommand({ messageId, target }: AskedIn) {
    return isTask(target)
        ? `haus task send ${target.slice(taskPrefix.length)}`
        : `haus message send --target "${target}" --reply-to ${shortInboxId(messageId)}`;
}

function isTask(target: string) {
    return target.startsWith(taskPrefix);
}

const taskPrefix = 'task:';
