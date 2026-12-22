import { expect, test } from 'bun:test';
import { cutSettleMs, drainLimitMs, linkCloseMs } from './drain-runner.ts';

interface Workflow {
    jobs: { deploy: { steps: { name?: string; run?: string; 'timeout-minutes'?: number }[] } };
}

test('Docker and the deploy step both outwait the longest drain', async () => {
    const compose = Bun.YAML.parse(await read('../../server/compose.yml')) as {
        services: Record<string, { stop_grace_period?: string }>;
    };
    const workflow = Bun.YAML.parse(
        await read('../../../.github/workflows/deploy-haus-server.yml')
    ) as Workflow;
    const step = workflow.jobs.deploy.steps.find(({ name }) => name === 'Drain the Agent runner');
    const composeGraceMs =
        1000 *
        Number(/^(\d+)s$/u.exec(compose.services['haus-runner']?.stop_grace_period ?? '')?.[1]);
    const deployGraceMs = 1000 * Number(/docker stop -t (\d+)/u.exec(step?.run ?? '')?.[1]);
    const longestDrainMs = drainLimitMs + cutSettleMs + linkCloseMs;

    expect(composeGraceMs).toBeGreaterThan(longestDrainMs);
    expect(deployGraceMs).toBe(composeGraceMs);
    expect((step?.['timeout-minutes'] ?? 0) * 60_000).toBeGreaterThan(deployGraceMs);
});

function read(path: string) {
    return Bun.file(new URL(path, import.meta.url)).text();
}
