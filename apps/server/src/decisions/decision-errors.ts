export class DecisionClosedError extends Error {
    constructor(decisionId: string) {
        super(`Decision ${decisionId} is no longer open.`);
        this.name = 'DecisionClosedError';
    }
}

export class DecisionNotFoundError extends Error {
    constructor() {
        super('No Decision exists in this Server with that id.');
        this.name = 'DecisionNotFoundError';
    }
}
