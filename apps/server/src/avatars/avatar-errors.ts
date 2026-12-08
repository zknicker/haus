export class AvatarDeniedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AvatarDeniedError';
    }
}

export class AvatarOwnerNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AvatarOwnerNotFoundError';
    }
}

export type AvatarRejection = 'media_type' | 'size';

export class AvatarRejectedError extends Error {
    readonly code: AvatarRejection;

    constructor(code: AvatarRejection, message: string) {
        super(message);
        this.code = code;
        this.name = 'AvatarRejectedError';
    }
}
