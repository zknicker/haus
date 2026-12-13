export class AgentChatViewStaleError extends Error {
    readonly code = 'CHAT_VIEW_STALE';
    readonly status = 409;

    constructor() {
        super('The Chat changed after this Agent last saw it. Read the target and try again.');
        this.name = 'AgentChatViewStaleError';
    }
}
