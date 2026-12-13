export class GithubNotImplementedError extends Error {
    constructor(what: string) {
        super(`${what} is not implemented yet.`);
        this.name = 'GithubNotImplementedError';
    }
}
