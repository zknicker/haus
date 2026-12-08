export type GithubRefusalCode = 'BAD_REQUEST' | 'CONFLICT' | 'FORBIDDEN' | 'NOT_FOUND';

export class GithubRefusedError extends Error {
    constructor(
        readonly code: GithubRefusalCode,
        readonly reason: string,
        detail: string
    ) {
        super(`${reason}: ${detail}`);
        this.name = 'GithubRefusedError';
    }
}

export class GithubSignInRequiredError extends GithubRefusedError {
    constructor(detail = 'Sign in to GitHub again from Settings → Connections.') {
        super('BAD_REQUEST', 'github_sign_in_required', detail);
        this.name = 'GithubSignInRequiredError';
    }
}

export class GithubAppUnavailableError extends GithubRefusedError {
    constructor() {
        super(
            'BAD_REQUEST',
            'github_app_unconfigured',
            'The Haus GitHub App is not configured on this Server.'
        );
        this.name = 'GithubAppUnavailableError';
    }
}
