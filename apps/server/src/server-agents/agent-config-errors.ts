export class AgentConfigDeniedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AgentConfigDeniedError';
    }
}

export class AgentDeleteDeniedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AgentDeleteDeniedError';
    }
}
