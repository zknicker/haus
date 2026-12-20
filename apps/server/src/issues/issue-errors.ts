export class IssueNotFoundError extends Error {
    constructor(message = 'No Issue exists with that id on this Server.') {
        super(message);
        this.name = 'IssueNotFoundError';
    }
}

export class IssueConflictError extends Error {
    constructor(current: number, expected: number) {
        super(`The Issue changed (version ${current}, expected ${expected}). Reload and retry.`);
        this.name = 'IssueConflictError';
    }
}

export class IssueInvariantError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'IssueInvariantError';
    }
}

export class IssueTakenError extends Error {
    readonly holder: string;

    constructor(code: string, holder: string) {
        super(`${code} is assigned to ${holder}, not the assignee you expected.`);
        this.name = 'IssueTakenError';
        this.holder = holder;
    }
}

export class IssueAssigneeArchivedError extends Error {
    constructor(code: string | null) {
        super(
            `${code ?? 'An open Issue'} cannot be assigned to an archived Task. Assign it to someone active, or unarchive the Task first.`
        );
        this.name = 'IssueAssigneeArchivedError';
    }
}

export class IssueParentProjectError extends Error {
    constructor() {
        super('A parent Issue must be in the same Project.');
        this.name = 'IssueParentProjectError';
    }
}

export class IssueParentCycleError extends Error {
    constructor(code: string, parent: string) {
        super(`${parent} is ${code} or one of its sub-issues, so it cannot be its parent.`);
        this.name = 'IssueParentCycleError';
    }
}

export class IssueProjectNotHomeError extends Error {
    readonly nextAction: string;

    constructor(code: string | null, filed = false) {
        super(issueProjectNotHomeMessage(code, filed));
        this.name = 'IssueProjectNotHomeError';
        this.nextAction = filed
            ? `Comment on ${code} with what should change; its assignee decides.`
            : 'Use --reply-to <commentId> to answer a comment that mentions you, or file an Issue with haus issue create --project <KEY> --assignee @<captain>.';
    }
}

export class IssueAssigneeRequiredError extends Error {
    constructor(projectKey: string, captains: readonly string[]) {
        super(
            `An Issue filed in ${projectKey} from outside it needs an assignee: one of ${projectKey}'s Captains (${captainList(captains)}).`
        );
        this.name = 'IssueAssigneeRequiredError';
    }
}

export class IssueAssigneeNotInProjectError extends Error {
    constructor(projectKey: string, assignee: string, captains: readonly string[]) {
        super(
            `${assignee} is not a Captain of ${projectKey}. An Issue filed there from outside goes to one of its Captains (${captainList(captains)}).`
        );
        this.name = 'IssueAssigneeNotInProjectError';
    }
}

function issueProjectNotHomeMessage(code: string | null, filed: boolean) {
    if (code === null) {
        return 'You have no home Project, so name the Project to file in with --project.';
    }
    return filed
        ? `You filed ${code} in another Project, so you may comment on it and edit its title and description, nothing else.`
        : `${code} is in another Project and neither assigned to you nor filed by you, so you cannot change it.`;
}

function captainList(captains: readonly string[]) {
    return captains.length > 0 ? captains.join(', ') : 'it has none yet';
}

export function requireIssueVersion(current: number, expected: number) {
    if (current !== expected) {
        throw new IssueConflictError(current, expected);
    }
}
