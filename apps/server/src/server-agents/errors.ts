import { agentDescriptionTooLongMessage, isAgentDescriptionWriteAllowed } from '@haus/api';

export class AgentCreateConflictError extends Error {
    constructor(message = 'That creation nonce already belongs to a different Agent.') {
        super(message);
        this.name = 'AgentCreateConflictError';
    }
}

export class AgentCreateNoComputerError extends Error {
    constructor() {
        super('The creating Agent has no assigned Computer to give the new Agent.');
        this.name = 'AgentCreateNoComputerError';
    }
}

export class AgentTargetNotFoundError extends Error {
    constructor(handle: string) {
        super(`No active Agent on this Server answers to "@${handle}".`);
        this.name = 'AgentTargetNotFoundError';
    }
}

export class AgentDescriptionTooLongError extends Error {
    constructor() {
        super(agentDescriptionTooLongMessage);
        this.name = 'AgentDescriptionTooLongError';
    }
}

export function assertAgentDescriptionWrite(next: string | null, stored: string | null): void {
    if (!isAgentDescriptionWriteAllowed(next, stored)) {
        throw new AgentDescriptionTooLongError();
    }
}
