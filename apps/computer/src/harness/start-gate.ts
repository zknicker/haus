export class HarnessStartupTimeoutError extends Error {
    constructor(deadlineMs: number) {
        super(
            `The Agent runtime did not finish starting within ${Math.round(deadlineMs / 1000)} seconds (startup timed out).`
        );
        this.name = 'HarnessStartupTimeoutError';
    }
}
