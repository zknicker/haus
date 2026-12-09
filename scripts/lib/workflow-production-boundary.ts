import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const productionTokenBoundaryIssues = (workflowsRoot: string) => {
    const workflows = new Map(
        readdirSync(workflowsRoot)
            .filter((name) => /\.ya?ml$/u.test(name))
            .map((name) => [name, workflowJobs(readFileSync(join(workflowsRoot, name), 'utf8'))])
    );
    const issues: string[] = [];
    for (const [name, jobs] of workflows) {
        for (const [job, body] of jobs) {
            const where = `.github/workflows/${name} job ${job}`;
            if (/^\s*secrets:\s*inherit\s*$/mu.test(body)) {
                issues.push(`${where} passes every secret with secrets: inherit.`);
            }
            if (runsInProduction(body)) {
                continue;
            }
            const called = localReusableWorkflow.exec(body)?.[1];
            const calledJobs = called ? workflows.get(called) : undefined;
            if (calledJobs && [...calledJobs.values()].every(runsInProduction)) {
                continue;
            }
            for (const token of productionEnvironmentSecrets) {
                if (body.includes(`secrets.${token}`)) {
                    issues.push(`${where} reads ${token} outside the production Environment.`);
                }
            }
        }
    }
    return issues;
};

const productionEnvironmentSecrets = [
    'GH_DEPLOY_AGENT_PRODUCTION_OP_TOKEN',
    'GH_RELEASE_AGENT_TOOLING_OP_TOKEN',
] as const;
const localReusableWorkflow = /^ {4}uses:\s*\.\/\.github\/workflows\/([^\s@]+)\s*$/mu;

const runsInProduction = (jobBody: string) =>
    /^ {4}environment:\s*(?:production\s*$|\n {6}name:\s*production\s*$)/mu.test(jobBody);

const workflowJobs = (workflow: string) => {
    const jobs = new Map<string, string>();
    const lines = workflow.split('\n');
    const start = lines.findIndex((line) => /^jobs:\s*$/u.test(line));
    if (start < 0) {
        return jobs;
    }
    let current: string | undefined;
    for (const line of lines.slice(start + 1)) {
        if (/^\S/u.test(line)) {
            break;
        }
        const id = /^ {2}([A-Za-z0-9_-]+):\s*$/u.exec(line)?.[1];
        if (id) {
            current = id;
            jobs.set(id, '');
        } else if (current) {
            jobs.set(current, `${jobs.get(current)}${line}\n`);
        }
    }
    return jobs;
};
