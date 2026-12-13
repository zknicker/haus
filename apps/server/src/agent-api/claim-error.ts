export class AgentClaimError extends Error {}

export class AgentClaimNonceReusedError extends Error {
    constructor() {
        super('That claim creation nonce was already used for a different request.');
        this.name = 'AgentClaimNonceReusedError';
    }
}
