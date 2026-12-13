import type { GithubTriggerEvent } from '@haus/api';

type CiTriggerEvent = Extract<
    GithubTriggerEvent,
    { event: 'check_run' | 'check_suite' | 'workflow_job' | 'workflow_run' }
>;

type CollaborationTriggerEvent = Exclude<GithubTriggerEvent, CiTriggerEvent>;

export function sampleGithubPayload(entry: GithubTriggerEvent, repository: string) {
    const [owner = 'sample'] = repository.split('/');
    const common = {
        repository: { full_name: repository, html_url: `https://github.com/${repository}` },
        sender: { login: owner },
    };
    switch (entry.event) {
        case 'workflow_run':
        case 'workflow_job':
        case 'check_suite':
        case 'check_run':
            return { ...common, ...sampleCiEvent(entry) };
        default:
            return { ...common, ...sampleCollaborationEvent(entry) };
    }
}

function sampleCiEvent(entry: CiTriggerEvent) {
    const action = entry.actions[0];
    const branch = entry.branches?.[0] ?? 'main';
    const conclusion = entry.conclusions?.[0] ?? 'failure';
    switch (entry.event) {
        case 'workflow_run':
            return {
                action,
                workflow_run: {
                    conclusion,
                    head_branch: branch,
                    id: 0,
                    name: 'Sample workflow',
                    path: entry.workflows?.[0] ?? '.github/workflows/sample.yml',
                    run_number: 0,
                    status: 'completed',
                },
            };
        case 'workflow_job':
            return {
                action,
                workflow_job: { conclusion, head_branch: branch, id: 0, name: 'sample' },
            };
        case 'check_suite':
            return { action, check_suite: { conclusion, head_branch: branch, id: 0 } };
        case 'check_run':
            return {
                action,
                check_run: {
                    check_suite: { head_branch: branch },
                    conclusion,
                    id: 0,
                    name: entry.checkNames?.[0] ?? 'sample',
                },
            };
    }
}

function sampleCollaborationEvent(entry: CollaborationTriggerEvent) {
    switch (entry.event) {
        case 'deployment_status':
            return {
                action: 'created',
                deployment: { environment: 'sample', ref: 'main' },
                deployment_status: {
                    environment: entry.environments?.[0] ?? 'sample',
                    state: entry.states?.[0] ?? 'failure',
                },
            };
        case 'pull_request':
            return {
                action: entry.actions[0],
                pull_request: {
                    base: { ref: entry.baseBranches?.[0] ?? 'main' },
                    number: 0,
                    title: 'Sample pull request',
                },
            };
        case 'pull_request_review':
            return {
                action: entry.actions[0],
                pull_request: { number: 0, title: 'Sample pull request' },
                review: { state: entry.states?.[0] ?? 'approved' },
            };
        case 'push':
            return { commits: [], ref: `refs/heads/${entry.branches?.[0] ?? 'main'}` };
        case 'issues':
            return { action: entry.actions[0], issue: { number: 0, title: 'Sample issue' } };
        case 'release':
            return {
                action: entry.actions[0],
                release: { name: 'Sample release', tag_name: 'v0.0.0' },
            };
    }
}
