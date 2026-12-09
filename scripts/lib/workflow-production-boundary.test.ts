import { expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { productionTokenBoundaryIssues } from './workflow-production-boundary.ts';

const token = ['$', '{{ secrets.GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN }}'].join('');

const workflowsWith = (files: Record<string, string>) => {
    const root = mkdtempSync(join(tmpdir(), 'haus-workflows-'));
    for (const [name, body] of Object.entries(files)) {
        writeFileSync(join(root, name), body);
    }
    return root;
};

test('a pull-request job that reads the production token is refused', () => {
    const root = workflowsWith({
        'quality.yml': `on:\n  pull_request:\njobs:\n  check:\n    runs-on: ubuntu-latest\n    env:\n      CI_OP_TOKEN: ${token}\n`,
    });
    expect(productionTokenBoundaryIssues(root)).toEqual([
        '.github/workflows/quality.yml job check reads GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN outside the production Environment.',
    ]);
});

test('jobs in the production Environment may read the token, in either YAML form', () => {
    const root = workflowsWith({
        'release.yml': `jobs:\n  short:\n    environment: production\n    env:\n      T: ${token}\n  long:\n    environment:\n      name: production\n      url: https://haus.chat\n    env:\n      T: ${token}\n`,
    });
    expect(productionTokenBoundaryIssues(root)).toEqual([]);
});

test('a reusable call passes the token by name only into production jobs', () => {
    const root = workflowsWith({
        'deploy.yml': `on:\n  workflow_call:\njobs:\n  deploy:\n    environment:\n      name: production\n`,
        'loose.yml': `on:\n  workflow_call:\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n`,
        'release.yml': `jobs:\n  promote:\n    uses: ./.github/workflows/deploy.yml\n    secrets:\n      GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN: ${token}\n  leak:\n    uses: ./.github/workflows/loose.yml\n    secrets:\n      GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN: ${token}\n`,
    });
    expect(productionTokenBoundaryIssues(root)).toEqual([
        '.github/workflows/release.yml job leak reads GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN outside the production Environment.',
    ]);
});

test('secrets: inherit is refused even in a production job', () => {
    const root = workflowsWith({
        'deploy.yml': `jobs:\n  deploy:\n    uses: other/repo/.github/workflows/x.yml@main\n    secrets: inherit\n`,
    });
    expect(productionTokenBoundaryIssues(root)).toEqual([
        '.github/workflows/deploy.yml job deploy passes every secret with secrets: inherit.',
    ]);
});
