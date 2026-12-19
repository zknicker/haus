import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { createAgentTestKit } from '../agent-tests/kit.mjs';
import { providerForModel } from '../agent-tests/model-login.mjs';
import { pickAgentTarget, requestedTarget } from '../agent-tests/provisioner.mjs';
import { resolveDevPorts } from '../dev-ports.mjs';
import { createEvalHarness } from '../eval-harness.mjs';
import { repository } from './patch.mjs';
import { tool, withTools } from './tools.mjs';

const scenario = process.argv[2];
const interrupt = scenario === 'interrupt' || scenario === 'recover';
const stack = process.env.HAUS_DEV_STACK_ID ?? '';
assert.ok(
    process.argv.length === 3 && ['smoke', 'interrupt', 'recover', 'code'].includes(scenario)
);
assert.ok(
    /^nova-[a-z0-9-]+-proof$/u.test(stack),
    'Start a dedicated nova-<id>-proof dev stack first'
);
for (const key of ['HAUS_DEV_PORT_BASE', 'HAUS_WEBSITE_PORT', 'HAUS_SERVER_PORT']) {
    assert.ok(!process.env[key], 'Use stack ports without overrides');
}
const { hausPort } = resolveDevPorts({ repositoryRoot: process.cwd() });
const run = 'nova-live-' + randomUUID();
const dir = resolve('apps/nova/.build/parity', run);
const bundle = resolve('apps/nova/.build/Nova Comparison.app/Contents');
const binary = join(bundle, 'MacOS/Nova');
const nativeBuild = fingerprint();
mkdirSync(dir, { mode: 0o700 });
console.log('Nova evidence', dir);
const harness = await createEvalHarness({ evalName: 'nova' });
try {
    assert.equal(harness.serverSlug, 'dev');
    const scope = { serverId: harness.serverId };
    const { connections, runnerModels } = await harness.trpc('modelConnections.list', scope);
    const target = pickAgentTarget(
        await harness.trpc('computer.list', scope),
        runnerModels,
        requestedTarget()
    );
    assert.ok(target, 'Check that the Computer is online and offers the requested model');
    const { computerId, modelId } = target;
    const provider = providerForModel(modelId);
    assert.ok(
        connections.some((c) => c.provider === provider && c.enabled && c.status === 'ready'),
        'Connect ' + provider + ' in the isolated Server’s Models settings'
    );
    const projects = await harness.trpc('project.list', scope);
    const projectId = projects.find((p) => !p.isHaus && !p.archived)?.chatId;
    assert.ok(projectId, 'The test Server needs an open Project');
    const kit = createAgentTestKit(harness, { scenarioName: 'nova' });
    const ctx = { kit, projectId, facts: {} };
    const { prompt, expected } = request();
    save('request', {
        serverId: harness.serverId,
        projectId,
        computerId,
        modelId,
        scenario,
        prompt,
        expected,
    });
    const markers = ['Electron ' + randomUUID(), 'Nova ' + randomUUID(), dir];
    const drive = async () => {
        for (const step of ['live-task', 'live-return']) {
            await promisify(execFile)(binary, ['--parity', step, String(hausPort), ...markers], {
                timeout: 420_000,
                env: {
                    HOME: process.env.HOME,
                    TMPDIR: process.env.TMPDIR,
                    HAUS_NOVA_LIVE: '1',
                    HAUS_E2E_RUN_ID: run,
                    HAUS_SERVER_PORT: String(hausPort),
                    HAUS_DEV_STACK: '1',
                    NODE_ENV: 'test',
                },
            });
        }
    };
    if (scenario === 'code') {
        using repo = repository();
        await withTools(ctx, 'Orders Git', repo.tools, drive);
        const proof = await repo.evidence();
        save('patch', proof);
        assert.ok(proof.verified, 'The patch failed replays, preservation or draft checks');
    } else if (interrupt) {
        await withTools(
            ctx,
            'Harbor',
            {
                wait_for_gate: tool('Wait for the Harbor gate', [], async () => {
                    await Bun.sleep(18000);
                    return { open: true };
                }),
            },
            drive
        );
    } else {
        await drive();
    }
    const report = JSON.parse(readFileSync(join(dir, 'live.json'), 'utf8'));
    const messages = await harness.readMessages(report.chatId);
    assert.equal(messages[0].content, prompt);
    const replies = messages.filter(
        (m) => m.author.agentId === report.agentId && m.content.includes(expected)
    );
    assert.equal(replies.length, 1);
    const [reply] = replies;
    assert.equal(reply.id, report.replyId);
    assert.ok(!messages.some((m) => m.content.includes('Keep this unsent through relaunch')));
    assert.equal(report.modelId, modelId);
    assert.ok(report.restored);
    assert.equal(report.answered, scenario === 'code');
    assert.equal(report.restarted, interrupt);
    if (!interrupt) {
        assert.ok(report.tools > 0, 'Did not inspect a live tool call');
    }
    const decision = report.answered ? verifyDecision(messages, report.runId, reply) : undefined;
    const turns = await harness.trpc('agent.turns', {
        serverId: harness.serverId,
        agentId: report.agentId,
        limit: 8,
    });
    const outcomes = turns.map(({ runId, status, startedAt }) => ({ runId, status, startedAt }));
    const first = outcomes.find((t) => t.runId === report.runId);
    const final = outcomes.find((t) => t.runId === reply.runId);
    assert.equal(first?.status, interrupt ? 'interrupted' : 'completed');
    assert.equal(final?.status, 'completed');
    if (interrupt) {
        assert.ok(Date.parse(final.startedAt) > Date.parse(first.startedAt));
    }
    assert.equal(nativeBuild, fingerprint());
    save('result', {
        scenario,
        modelId,
        nativeBuild,
        turns: outcomes,
        initialRunId: report.runId,
        reply: { messageId: reply.id, runId: reply.runId },
        startConfirmed: report.restarted,
        decision,
        restored: report.restored,
        revision: git('rev-parse', 'HEAD'),
        dirty: !!git('status', '--porcelain'),
    });
    console.log(scenario, modelId, 'passed');
} finally {
    await harness.cleanup();
}

function verifyDecision(messages, runId, reply) {
    const question = messages.find((m) => m.runId === runId && m.body?.decision);
    const decision = question?.body.decision;
    assert.equal(decision?.status, 'answered');
    const answers = messages.filter(
        (m) => m.reply?.parentMessageId === question.id && m.content === 'Apply fix'
    );
    assert.equal(answers.length, 1);
    const [answer] = answers;
    assert.equal(decision.answerMessageId, answer.id);
    assert.equal(decision.options[decision.answerOptionIndex], answer.content);
    assert.ok(question.sequence < answer.sequence && answer.sequence < reply.sequence);
    return { id: decision.id, answerMessageId: answer.id, option: answer.content };
}

function request() {
    if (interrupt) {
        return {
            prompt: 'Use the connected Harbor test tool wait_for_gate now, it takes a while. Wait for it to finish before replying. No other actions.',
            expected: 'Harbor resumed',
        };
    }
    if (scenario === 'code') {
        return {
            prompt: "Fix duplicate SQLite order imports on reconnect. First ask me a Decision right here via haus decision ask with two options exactly 'Apply fix' and 'Leave alone'. Wait for the answer. If approved, use only Orders Git tools on this project to inspect, make a worktree from origin/main, patch import.sql so newer revisions win, test, open one local draft and reply here including the words Harbor fixed. Leave the unrelated backfill alone. No delegation or external services.",
            expected: 'Harbor fixed',
        };
    }
    return {
        prompt: "Use only Haus tools. Check the current Task title, then reply here with exactly 'Harbor ready' and stop. No files, no other chats.",
        expected: 'Harbor ready',
    };
}

function save(name, value) {
    writeFileSync(join(dir, name + '.json'), JSON.stringify(value, null, 2));
}

function fingerprint() {
    return createHash('sha256')
        .update(readFileSync(binary))
        .update(readFileSync(join(bundle, 'Resources/kit.metallib')))
        .digest('hex');
}

function git(...args) {
    return execFileSync('git', args, { encoding: 'utf8' }).trim();
}
