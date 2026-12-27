import { type ChatLaneRefusalCode, chatLaneRefusalDataKey } from '@haus/api';

export interface LaneProject {
    key: string;
    name: string;
}

export class ChatLaneRefusalError extends Error {
    readonly code: ChatLaneRefusalCode;
    readonly nextAction: string;

    constructor(code: ChatLaneRefusalCode, message: string, nextAction: string) {
        super(message);
        this.name = 'ChatLaneRefusalError';
        this.code = code;
        this.nextAction = nextAction;
    }
}

export class MentionOutsideChannelError extends ChatLaneRefusalError {
    constructor(input: {
        channel: string;
        handles: readonly string[];
        withoutHandle: readonly string[];
    }) {
        const handles = input.handles.map((handle) => `@${handle}`);
        const names = [...handles, ...input.withoutHandle];
        super(
            'MENTION_OUTSIDE_CHANNEL',
            `${names.join(', ')} ${names.length > 1 ? 'aren’t' : 'isn’t'} in #${input.channel}, so this won’t reach them.`,
            input.withoutHandle.length > 0
                ? `Remove the @mention and send again. ${input.withoutHandle.join(', ')} ${input.withoutHandle.length > 1 ? 'have' : 'has'} no handle yet, so they join from the App.`
                : `Add them first with haus channel add "#${input.channel}" ${handles.join(' ')}, or remove the @mention and send again.`
        );
        this.name = 'MentionOutsideChannelError';
    }
}

export class PostOutsideChannelError extends ChatLaneRefusalError {
    constructor(input: { channel: string; handle: string | null }) {
        super(
            'POST_OUTSIDE_CHANNEL',
            `You’re not in #${input.channel}. You can read it, and you post only in channels you’re in.`,
            input.handle
                ? `Join it first with haus channel add "#${input.channel}" @${input.handle}, then send again.`
                : 'A Task posts only in its own chat.'
        );
        this.name = 'PostOutsideChannelError';
    }
}

export class PersonOutsideChannelError extends ChatLaneRefusalError {
    constructor(channel: string) {
        super(
            'POST_OUTSIDE_CHANNEL',
            `You’re not in #${channel}. Choose “Join channel” to write here.`,
            'Choose “Join channel”, then try again.'
        );
        this.name = 'PersonOutsideChannelError';
    }
}

export class MentionOutsideProjectError extends ChatLaneRefusalError {
    constructor(input: {
        captains: ReadonlyArray<{ handle: string; home: LaneProject | null }>;
        room: LaneProject;
    }) {
        const homes = input.captains.map(({ handle, home }) =>
            home ? `@${handle} works in ${home.name}` : `@${handle} has no Project`
        );
        const boards = [
            ...new Set(input.captains.flatMap(({ home }) => (home ? [boardOf(home)] : []))),
        ];
        const first = input.captains.find(({ home }) => home);
        super(
            'MENTION_OUTSIDE_PROJECT',
            `${homes.join(', ')}, so ${input.captains.length > 1 ? 'they' : 'it'} can't be ` +
                `@mentioned in a ${input.room.name} Task. Cross-Project work goes through an Issue on ` +
                `${boards.length > 0 ? boards.join(' or ') : 'that Project’s board'}.`,
            first?.home
                ? `Remove the @mention, and file an Issue on its board instead: haus issue create --project ${first.home.key} --assignee @${first.handle}.`
                : 'Remove the @mention and send again.'
        );
        this.name = 'MentionOutsideProjectError';
    }
}

export class PostOutsideProjectError extends ChatLaneRefusalError {
    constructor(input: {
        captains: readonly string[];
        home: LaneProject | null;
        room: LaneProject;
    }) {
        const where = input.home
            ? `${input.home.name} Tasks, your Captain chat, and the channels you’re in`
            : 'your Captain chat and the channels you’re in';
        super(
            'POST_OUTSIDE_PROJECT',
            `That Task belongs to ${input.room.name}. You post only in ${where}. ` +
                'Reading there stays open.',
            `To ask ${input.room.name} for work, file an Issue on ${boardOf(input.room)} ` +
                `assigned to one of its Captains: haus issue create --project ${input.room.key} ` +
                `--assignee @${input.captains[0] ?? '<captain>'}.`
        );
        this.name = 'PostOutsideProjectError';
    }
}

export function chatLaneErrorData(error: { cause?: unknown }) {
    return {
        [chatLaneRefusalDataKey]:
            error.cause instanceof ChatLaneRefusalError ? { code: error.cause.code } : undefined,
    };
}

function boardOf(project: LaneProject) {
    return `the ${project.key} board`;
}
