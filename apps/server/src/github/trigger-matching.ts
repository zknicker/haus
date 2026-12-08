import type { GithubTriggerEvent, GithubTriggerEventName, GithubTriggerEvents } from '@haus/api';
import { githubTriggerEventNameSchema } from '@haus/api';
import { field, labelNames, type Payload, text } from './event-projection/payload.ts';
import { matchesSelection } from './trigger-pattern.ts';

// Which `github` Triggers a delivery wakes (specs/github-triggers.md#events).
// Entries are OR'd; within one entry every present filter must pass, and a
// filter passes when any of its values matches. Absent filters match anything.

const collaboratorAssociations = new Set(['COLLABORATOR', 'MEMBER', 'OWNER']);

export function triggerEventName(event: string): GithubTriggerEventName | null {
    const parsed = githubTriggerEventNameSchema.safeParse(event);
    return parsed.success ? parsed.data : null;
}

export function matchesGithubEvents(
    events: GithubTriggerEvents,
    event: GithubTriggerEventName,
    payload: Payload
): boolean {
    return events.some((entry) => entry.event === event && matchesEntry(entry, payload));
}

export function repositoryInScope(input: {
    accessibleRepositoryIds: readonly number[];
    repositoryId: number;
    scope: { repositoryIds: readonly number[]; repositoryScope: 'installation' | 'repositories' };
}): boolean {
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
): boolean {
    return entry.event === event && matchesEntry(entry, payload);
}

function matchesEntry(entry: GithubTriggerEvent, payload: Payload): boolean {
    const action = text(payload, 'action');
    const repository = field(payload, 'repository');
    if (
        !(
            matchesSelection(
                entry.repositories,
                entry.repositoriesIgnore,
                text(repository, 'full_name')
            ) &&
            matchesSelection(
                entry.actors,
                entry.actorsIgnore,
                text(field(payload, 'sender'), 'login')
            )
        )
    ) {
        return false;
    }
    const defaultBranch = text(repository, 'default_branch');
    switch (entry.event) {
        case 'workflow_run': {
            const run = field(payload, 'workflow_run');
            return (
                matchesCiResult(entry, action, run, text(run, 'head_branch'), defaultBranch, {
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
            return matchesCiResult(entry, action, job, text(job, 'head_branch'), defaultBranch, {
                trusted: workflowJobTrusted,
            });
        }
        case 'check_suite': {
            const suite = field(payload, 'check_suite');
            const headBranch = text(suite, 'head_branch');
            return matchesCiResult(entry, action, suite, headBranch, defaultBranch, {
                trusted: checkTrusted(headBranch),
            });
        }
        case 'check_run': {
            const run = field(payload, 'check_run');
            const headBranch = text(field(run, 'check_suite'), 'head_branch');
            return (
                matchesCiResult(entry, action, run, headBranch, defaultBranch, {
                    trusted: checkTrusted(headBranch),
                }) && matchesSelection(entry.checkNames, entry.checkNamesIgnore, text(run, 'name'))
            );
        }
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
        default:
            return false;
    }
}

function matchesPush(
    branches: readonly string[] | undefined,
    ignored: readonly string[] | undefined,
    payload: Payload,
    defaultBranch: string | null
): boolean {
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

function oneOf(values: readonly string[] | undefined, value: string | null): boolean {
    return values === undefined || (value !== null && values.includes(value));
}

function anyLabel(filter: readonly string[] | undefined, labels: readonly string[]): boolean {
    if (!filter) {
        return true;
    }
    const wanted = new Set(filter.map((label) => label.toLowerCase()));
    return labels.some((label) => wanted.has(label.toLowerCase()));
}

type CiResultEntry = Extract<
    GithubTriggerEvent,
    { event: 'check_run' | 'check_suite' | 'workflow_job' | 'workflow_run' }
>;

function matchesCiResult(
    entry: CiResultEntry,
    action: string | null,
    result: unknown,
    headBranch: string | null,
    defaultBranch: string | null,
    origin: { trusted: boolean }
) {
    return (
        oneOf(entry.actions, action) &&
        oneOf(entry.conclusions, text(result, 'conclusion')) &&
        matchesSelection(entry.branches, entry.branchesIgnore, headBranch, defaultBranch) &&
        authorAllowed(entry.authors, origin.trusted)
    );
}

function authorAllowed(authors: 'anyone' | 'collaborators', trusted: boolean): boolean {
    return authors === 'anyone' || trusted;
}

function associationTrusted(association: string | null): boolean {
    return association !== null && collaboratorAssociations.has(association);
}

function sameRepository(headFullName: string | null, baseFullName: string | null): boolean {
    return headFullName !== null && baseFullName !== null && headFullName === baseFullName;
}

// WARNING: A fork PR's `workflow_job` carries a real non-null `head_branch`, so nothing in its payload can mark it trusted.
const workflowJobTrusted = false;

/**
 * `check_suite`/`check_run` report a null `head_branch` when their commit
 * lives only in a fork (GitHub's own documented behavior), but the same null
 * also shows up for a tag push and a detached-commit check — GitHub has no
 * per-event field that tells these apart. So a default-gated `check_suite` or
 * `check_run` Trigger also misses tag- and detached-commit-triggered checks,
 * not only fork ones; `authors: anyone` or a matching `actors` entry gets
 * them back. Documented in specs/github-triggers.md#events and the website's
 * Authors hint rather than solved here, since nothing in the payload
 * distinguishes the two.
 */
function checkTrusted(headBranch: string | null): boolean {
    return headBranch !== null;
}
