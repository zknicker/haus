import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import { reportRunnerModels } from './runner.fixture.ts';

const fixture = agentCreationFixture();
const runtimes = [
    {
        id: 'codex',
        label: 'Codex',
        models: [
            {
                defaultReasoningEffort: 'medium',
                id: 'gpt-5.6-sol',
                label: 'GPT-5.6 Sol',
                reasoningEfforts: ['low', 'medium', 'high', 'xhigh'],
            },
        ],
    },
];

beforeAll(async () => {
    await reportRunnerModels(fixture.harness, { runtimes });
    await fixture.harness.sql`
        insert into repos (server_id, repository) values (${fixture.serverId}, 'haus/web')
    `;
});

function start(requestId: string, extra: Record<string, unknown>) {
    return fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Fix the flaky export test',
        requestId,
        serverId: fixture.serverId,
        ...extra,
    });
}

test('a person’s Task records its repo, base ref and reasoning effort', async () => {
    const { task } = await start('req-repo-ref-effort', {
        reasoningEffort: 'xhigh',
        ref: 'release/31',
        repo: 'Haus/Web',
    });
    expect(
        await fixture.harness.sql`
            select t.repo, t.repo_ref, a.desired_reasoning_effort
            from tasks t join agents a on a.id = t.agent_id
            where t.id = ${task.id}
        `
    ).toEqual([{ desired_reasoning_effort: 'xhigh', repo: 'haus/web', repo_ref: 'release/31' }]);
});

test('without a ref the Task starts on the default branch, and without an effort on the model’s default', async () => {
    const { task } = await start('req-repo-default', { repo: 'haus/web' });
    expect(
        await fixture.harness.sql`
            select t.repo, t.repo_ref, a.desired_reasoning_effort
            from tasks t join agents a on a.id = t.agent_id
            where t.id = ${task.id}
        `
    ).toEqual([{ desired_reasoning_effort: 'default', repo: 'haus/web', repo_ref: null }]);
});

test('a repo off the Server’s list, an effort the model lacks, or a ref without a repo starts nothing', async () => {
    await expect(start('req-repo-unknown', { repo: 'haus/elsewhere' })).rejects.toThrow(
        "haus/elsewhere is not one of this Server's repos, so no Task started."
    );
    await expect(start('req-effort-unsupported', { reasoningEffort: 'max' })).rejects.toThrow(
        'The model "gpt-5.6-sol" does not support Max reasoning.'
    );
    await expect(start('req-ref-alone', { ref: 'main' })).rejects.toThrow(
        'Name the repo of the `ref` with `repo`.'
    );
    expect(
        await fixture.harness.sql`
            select count(*)::int as count from tasks
            where start_request_id in ('req-repo-unknown', 'req-effort-unsupported', 'req-ref-alone')
        `
    ).toEqual([{ count: 0 }]);
});

test('branches answer unavailable while the Server has no GitHub App', async () => {
    expect(
        await fixture.owner.trpc.repo.branches.query({
            repository: 'haus/web',
            serverId: fixture.serverId,
        })
    ).toEqual({ status: 'unavailable' });
});
