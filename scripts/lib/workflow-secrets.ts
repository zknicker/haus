import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { productionTokenBoundaryIssues } from './workflow-production-boundary.ts';

export const workflowSecretIssues = (repositoryRoot: string) => {
    const issues: string[] = [];
    const deployWorkflowPath = join(repositoryRoot, '.github/workflows/deploy-haus-server.yml');
    const releaseHostWorkflowPath = join(
        repositoryRoot,
        '.github/workflows/deploy-release-host.yml'
    );
    const qualityWorkflowPath = join(repositoryRoot, '.github/workflows/quality.yml');
    const releaseWorkflowPath = join(repositoryRoot, '.github/workflows/release.yml');
    const releaseSetupActionPath = join(
        repositoryRoot,
        '.github/actions/setup-release-dependencies/action.yml'
    );
    const allowedWorkflowSecrets = new Map([
        [deployWorkflowPath, new Set(['GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN'])],
        [releaseHostWorkflowPath, new Set(['GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN'])],
        [qualityWorkflowPath, new Set(['MERCHBASE_HUGEICONS_LICENSE_KEY'])],
        [
            releaseWorkflowPath,
            new Set(['GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN', 'GH_RELEASE_AGENT_TOOLING_OP_TOKEN']),
        ],
    ]);
    const workflowContents = new Map<string, string>();
    for (const workflowPath of [
        deployWorkflowPath,
        releaseHostWorkflowPath,
        qualityWorkflowPath,
        releaseWorkflowPath,
    ]) {
        const workflow = readFileSync(workflowPath, 'utf8');
        workflowContents.set(workflowPath, workflow);
        for (const match of workflow.matchAll(/secrets\.([A-Z][A-Z0-9_]*)/gu)) {
            if (!allowedWorkflowSecrets.get(workflowPath)?.has(match[1])) {
                issues.push(
                    `${workflowPath.replace(`${repositoryRoot}/`, '')} reads undeclared workflow secret secrets.${match[1]}.`
                );
            }
        }
    }

    const githubDeploySecret = ['$', '{{ secrets.GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN }}'].join('');
    const githubReleaseSecret = ['$', '{{ secrets.GH_RELEASE_AGENT_TOOLING_OP_TOKEN }}'].join('');
    const githubHugeiconsSecret = ['$', '{{ secrets.MERCHBASE_HUGEICONS_LICENSE_KEY }}'].join('');
    const requiredWorkflowMappings: [string, string, string][] = [
        [
            deployWorkflowPath,
            `DEPLOY_AGENT_PRODUCTION_OP_TOKEN: ${githubDeploySecret}`,
            'deploy bootstrap',
        ],
        [
            releaseHostWorkflowPath,
            `DEPLOY_AGENT_PRODUCTION_OP_TOKEN: ${githubDeploySecret}`,
            'release-host deploy bootstrap',
        ],
        [
            qualityWorkflowPath,
            `MERCHBASE_HUGEICONS_LICENSE_KEY: ${githubHugeiconsSecret}`,
            'install key',
        ],
        [releaseWorkflowPath, `ci-op-token: ${githubDeploySecret}`, 'release dependency bootstrap'],
        [
            releaseWorkflowPath,
            `RELEASE_AGENT_TOOLING_OP_TOKEN: ${githubReleaseSecret}`,
            'release Tooling bootstrap',
        ],
    ];
    for (const [workflowPath, requiredMapping, role] of requiredWorkflowMappings) {
        if (!workflowContents.get(workflowPath)?.includes(requiredMapping)) {
            issues.push(
                `${workflowPath.replace(`${repositoryRoot}/`, '')} must map its ${role} to the role-specific slot.`
            );
        }
    }

    const releaseSetupAction = readFileSync(releaseSetupActionPath, 'utf8');
    const compositeBootstrapMapping = ['CI_OP_TOKEN: $', '{{ inputs.ci-op-token }}'].join('');
    if (!releaseSetupAction.includes(compositeBootstrapMapping)) {
        issues.push(
            '.github/actions/setup-release-dependencies/action.yml must scope the release dependency bootstrap to CI_OP_TOKEN.'
        );
    }
    issues.push(...productionTokenBoundaryIssues(join(repositoryRoot, '.github/workflows')));

    for (const [workflowPath, workflow] of workflowContents) {
        if (workflow.includes('CLOUD_AGENTS_DEVELOPMENT_OP_TOKEN')) {
            issues.push(
                `${workflowPath.replace(`${repositoryRoot}/`, '')} uses the cloud-agent bootstrap slot; that name belongs only to Cursor and Claude cloud environments.`
            );
        }
    }

    return issues;
};
