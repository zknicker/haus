import { type ChatLaneRefusalCode, chatLaneRefusalDataKey } from '@haus/api';

export interface LaneProject {
    key: string | null;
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

export class MentionOutsideProjectError extends ChatLaneRefusalError {
    constructor(input: {
        captains: ReadonlyArray<{ handle: string; home: LaneProject | null }>;
        room: LaneProject;
        roomIsTask: boolean;
    }) {
        const room = input.roomIsTask ? `a #${input.room.name} Task` : `#${input.room.name}`;
        const homes = input.captains.map(({ handle, home }) =>
            home ? `@${handle} works in #${home.name}` : `@${handle} has no Project`
        );
        const boards = [
            ...new Set(input.captains.flatMap(({ home }) => (home ? [boardOf(home)] : []))),
        ];
        const first = input.captains.find(({ home }) => home?.key);
        super(
            'MENTION_OUTSIDE_PROJECT',
            `${homes.join(', ')}, so ${input.captains.length > 1 ? 'they' : 'it'} can't be ` +
                `@mentioned in ${room}. Cross-Project work goes through an Issue on ` +
                `${boards.length > 0 ? boards.join(' or ') : 'that Project’s board'}.`,
            first?.home?.key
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
            ? `#${input.home.name}, your Captain chat, and #all`
            : 'your Captain chat and #all';
        super(
            'POST_OUTSIDE_PROJECT',
            `#${input.room.name} and its Tasks belong to another Project. You post only in ${where}. ` +
                'Reading there stays open.',
            `To ask #${input.room.name} for work, file an Issue on ${boardOf(input.room)} ` +
                `assigned to one of its Captains: haus issue create --project ${input.room.key ?? '<KEY>'} ` +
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
    return project.key ? `the ${project.key} board` : `#${project.name}’s board`;
}
