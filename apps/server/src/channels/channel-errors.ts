import type { ChannelErrorCode } from '@haus/api';

export class ChannelRefusalError extends Error {
    readonly code: ChannelErrorCode;

    constructor(code: ChannelErrorCode, message: string) {
        super(message);
        this.name = 'ChannelRefusalError';
        this.code = code;
    }
}

export class ChannelNameTakenError extends ChannelRefusalError {
    constructor(name: string) {
        super('CHANNEL_NAME_TAKEN', `A channel is already named #${name}.`);
        this.name = 'ChannelNameTakenError';
    }
}

export class ChannelMemberRetiredError extends ChannelRefusalError {
    constructor(handles: readonly string[]) {
        super(
            'CHANNEL_MEMBER_RETIRED',
            `${handles.map((handle) => `@${handle}`).join(', ')} ${handles.length > 1 ? 'are' : 'is'} retired and can’t be added to a channel.`
        );
        this.name = 'ChannelMemberRetiredError';
    }
}

export class ChannelMemberHasWorkError extends ChannelRefusalError {
    constructor(input: { channel: string; handle: string; work: readonly string[] }) {
        super(
            'CHANNEL_MEMBER_HAS_WORK',
            `@${input.handle} still has open work in #${input.channel}: ${input.work.join(', ')}. Finish or cancel it first.`
        );
        this.name = 'ChannelMemberHasWorkError';
    }
}

export class ChannelNotFoundError extends Error {
    constructor() {
        super('No channel exists on this Server with that id.');
        this.name = 'ChannelNotFoundError';
    }
}

export class ChannelMemberNotFoundError extends Error {
    constructor() {
        super('Only people and Captains on this Server can be added to a channel.');
        this.name = 'ChannelMemberNotFoundError';
    }
}

export class ChannelDeniedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ChannelDeniedError';
    }
}

export function channelErrorData(error: { cause?: unknown }) {
    return {
        channel:
            error.cause instanceof ChannelRefusalError ? { code: error.cause.code } : undefined,
    };
}
