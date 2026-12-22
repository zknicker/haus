const refusalCodes = {
    archived: 'CONFLICT',
    denied: 'FORBIDDEN',
    failed: 'UNPROCESSABLE_CONTENT',
    missing: 'NOT_FOUND',
    unavailable: 'CONFLICT',
} as const;

export class TaskWorkspaceRefusalError extends Error {
    constructor(
        readonly reason: keyof typeof refusalCodes,
        message: string
    ) {
        super(message);
        this.name = 'TaskWorkspaceRefusalError';
    }

    get code() {
        return refusalCodes[this.reason];
    }
}
