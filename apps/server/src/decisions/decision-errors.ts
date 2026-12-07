export class DecisionClosedError extends Error {
    constructor(message = 'This Decision is no longer open.') {
        super(message);
        this.name = 'DecisionClosedError';
    }
}

export class DecisionNotFoundError extends Error {
    constructor() {
        super('No Decision exists in this Server with that id.');
        this.name = 'DecisionNotFoundError';
    }
}
