import type { GithubTriggerEvent, GithubTriggerEventName, GithubTriggerEvents } from '@haus/api';
import { githubTriggerEventNameSchema } from '@haus/api';
import { field, labelNames, type Payload, text } from './event-projection/payload.ts';
import { matchesSelection } from './trigger-pattern.ts';

const collaboratorAssociations = new Set(['COLLABORATOR', 'MEMBER', 'OWNER']);

type CiResultEntry = Extract<
    GithubTriggerEvent,
    { event: 'check_run' | 'check_suite' | 'workflow_job' | 'workflow_run' }
>;

type CollaborationEntry = Exclude<GithubTriggerEvent, CiResultEntry>;

interface DeliveryContext {
    action: string | null;
    defaultBranch: string | null;
    payload: Payload;
    repository: Payload;
}

export function triggerEventName(event: string) {
    const parsed = githubTriggerEventNameSchema.safeParse(event);
    return parsed.success ? parsed.data : null;
}

export function matchesGithubEvents(
    events: GithubTriggerEvents,
    event: GithubTriggerEventName,
    payload: Payload
) {
    return events.some((entry) => entry.event === event && matchesEntry(entry, payload));
}

export function repositoryInScope(input: {
    accessibleRepositoryIds: readonly number[];
    repositoryId: number;
    scope: { repositoryIds: readonly number[]; repositoryScope: 'installation' | 'repositories' };
}) {
    if (!input.accessibleRepositoryIds.includes(input.repositoryId)) {
        return false;
    }
    return (
        input.scope.repositoryScope === 'installation' ||
        input.scope.repositoryIds.includes(input.repositoryId)
    );
}

export function matchesGithubGroup(
    entry: GithubTriggerEvent,
    event: GithubTriggerEventName,
    payload: Payload
) {
    return entry.event === event && matchesEntry(entry, payload);
}

function matchesEntry(entry: GithubTriggerEvent, payload: Payload) {
    const repository = field(payload, 'repository');
    if (!matchesOrigin(entry, payload, repository)) {
        return false;
    }
    const context: DeliveryContext = {
        action: text(payload, 'action'),
        defaultBranch: text(repository, 'default_branch'),
        payload,
        repository,
    };
    switch (entry.event) {
        case 'workflow_run':
        case 'workflow_job':
        case 'check_suite':
        case 'check_run':
            return matchesCiEntry(entry, context);
        default:
            return matchesCollaborationEntry(entry, context);
    }
}

function matchesOrigin(entry: GithubTriggerEvent, payload: Payload, repository: Payload) {
    return (
        matchesSelection(
            entry.repositories,
            entry.repositoriesIgnore,
            text(repository, 'full_name')
        ) &&
        matchesSelection(entry.actors, entry.actorsIgnore, text(field(payload, 'sender'), 'login'))
    );
}

function matchesCiEntry(entry: CiResultEntry, context: DeliveryContext) {
    const { payload, repository } = context;
    switch (entry.event) {
        case 'workflow_run': {
            const run = field(payload, 'workflow_run');
            return (
                matchesCiResult(entry, context, run, text(run, 'head_branch'), {
                    trusted: sameRepository(
                        text(field(run, 'head_repository'), 'full_name'),
                        text(repository, 'full_name')
                    ),
                }) &&
                matchesSelection(entry.workflows, entry.workflowsIgnore, text(run, 'path')) &&
                oneOf(entry.workflowEvents, text(run, 'event'))
            );
        }
        case 'workflow_job': {
            const job = field(payload, 'workflow_job');
            return matchesCiResult(entry, context, job, text(job, 'head_branch'), {
                trusted: workflowJobTrusted,
            });
        }
        case 'check_suite': {
            const suite = field(payload, 'check_suite');
            const headBranch = text(suite, 'head_branch');
            return matchesCiResult(entry, context, suite, headBranch, {
                trusted: checkTrusted(headBranch),
            });
        }
        case 'check_run': {
            const run = field(payload, 'check_run');
            const headBranch = text(field(run, 'check_suite'), 'head_branch');
            return (
                matchesCiResult(entry, context, run, headBranch, {
                    trusted: checkTrusted(headBranch),
                }) && matchesSelection(entry.checkNames, entry.checkNamesIgnore, text(run, 'name'))
            );
        }
    }
}

function matchesCollaborationEntry(entry: CollaborationEntry, context: DeliveryContext) {
    const { action, defaultBranch, payload } = context;
    switch (entry.event) {
        case 'deployment_status': {
            const status = field(payload, 'deployment_status');
            return (
                oneOf(entry.states, text(status, 'state')) &&
                matchesSelection(
                    entry.environments,
                    entry.environmentsIgnore,
                    text(status, 'environment') ?? text(field(payload, 'deployment'), 'environment')
                )
            );
        }
        case 'pull_request': {
            const pull = field(payload, 'pull_request');
            return (
                oneOf(entry.actions, action) &&
                matchesSelection(
                    entry.baseBranches,
                    entry.baseBranchesIgnore,
                    text(field(pull, 'base'), 'ref'),
                    defaultBranch
                ) &&
                anyLabel(entry.labels, labelNames(pull)) &&
                authorAllowed(entry.authors, associationTrusted(text(pull, 'author_association')))
            );
        }
        case 'pull_request_review': {
            const review = field(payload, 'review');
            return (
                oneOf(entry.actions, action) &&
                oneOf(entry.states, text(review, 'state')?.toLowerCase() ?? null) &&
                authorAllowed(entry.authors, associationTrusted(text(review, 'author_association')))
            );
        }
        case 'push':
            return matchesPush(entry.branches, entry.branchesIgnore, payload, defaultBranch);
        case 'issues': {
            const issue = field(payload, 'issue');
            return (
                oneOf(entry.actions, action) &&
                anyLabel(entry.labels, labelNames(issue)) &&
                authorAllowed(entry.authors, associationTrusted(text(issue, 'author_association')))
            );
        }
        case 'release':
            return oneOf(entry.actions, action);
    }
}

function matchesPush(
    branches: readonly string[] | undefined,
    ignored: readonly string[] | undefined,
    payload: Payload,
    defaultBranch: string | null
) {
    if (field(payload, 'deleted') === true) {
        return false;
    }
    const ref = text(payload, 'ref');
    if (!(branches || ignored)) {
        return true;
    }
    return (
        ref?.startsWith('refs/heads/') === true &&
        matchesSelection(branches, ignored, ref.slice(11), defaultBranch)
    );
}

function oneOf(values: readonly string[] | undefined, value: string | null) {
    return values === undefined || (value !== null && values.includes(value));
}

function anyLabel(filter: readonly string[] | undefined, labels: readonly string[]) {
    if (!filter) {
        return true;
    }
    const wanted = new Set(filter.map((label) => label.toLowerCase()));
    return labels.some((label) => wanted.has(label.toLowerCase()));
}

function matchesCiResult(
    entry: CiResultEntry,
    context: DeliveryContext,
    result: Payload,
    headBranch: string | null,
    origin: { trusted: boolean }
) {
    return (
        oneOf(entry.actions, context.action) &&
        oneOf(entry.conclusions, text(result, 'conclusion')) &&
        matchesSelection(entry.branches, entry.branchesIgnore, headBranch, context.defaultBranch) &&
        authorAllowed(entry.authors, origin.trusted)
    );
}

function authorAllowed(authors: 'anyone' | 'collaborators', trusted: boolean) {
    return authors === 'anyone' || trusted;
}

function associationTrusted(association: string | null) {
    return association !== null && collaboratorAssociations.has(association);
}

function sameRepository(headFullName: string | null, baseFullName: string | null) {
    return headFullName !== null && baseFullName !== null && headFullName === baseFullName;
}

// WARNING: A fork PR's `workflow_job` carries a real non-null `head_branch`, so nothing in its payload can mark it trusted.
const workflowJobTrusted = false;

function checkTrusted(headBranch: string | null) {
    return headBranch !== null;
}
