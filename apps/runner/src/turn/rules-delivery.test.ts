import { afterEach, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatMemoryBlock, formatRulesBlock, planRulesDelivery } from '@haus/agent-prompt';
import { type RunnerSessionPolicy, taskWarmIdleMs } from '@haus/api';
import { driveRoutes } from '../runner-drive-routes.ts';
import {
    cleanups,
    drainCleanups,
    runCredential,
    type ServerStandIn,
    serverStandIn,
} from '../runner-test-server.ts';
import { readAgentContext } from './agent-context.ts';
import { composeTurnPrompt, planMemoryDelivery, sessionAfterTurn } from './instructions.ts';
import { readAgentSession, resolveTurnSession, writeAgentSession } from './session-file.ts';

afterEach(drainCleanups);

const hausRules = { content: '# Haus\n- Answer in the Task.\n', path: 'haus/AGENTS.md' };
const projectRules = {
    content: '# product rules\n- Ship behind a flag.\n',
    path: 'projects/PROD/AGENTS.md',
};
const agentRules = {
    content: '- Post release notes in #product.\n',
    path: 'agents/blippy/AGENTS.md',
};
const memory = '# Memory\n- R3 ships Friday.\n';

const prompt = (...blocks: (string | null)[]) => [...blocks, 'Start.'].join('\n\n');

test('a fresh session receives the Haus, home Project, and own rules, then its memory', async () => {
    const { server, turn } = await agentDrive({
        'agents/blippy/MEMORY.md': memory,
        [agentRules.path]: agentRules.content,
        [hausRules.path]: hausRules.content,
        [projectRules.path]: projectRules.content,
    });

    expect(await turn(false)).toBe(
        prompt(formatRulesBlock([hausRules, projectRules, agentRules]), formatMemoryBlock(memory))
    );
    expect(drivePaths(server)).toEqual(
        [agentRules.path, 'agents/blippy/MEMORY.md', hausRules.path, projectRules.path].toSorted()
    );
});

test('a resumed session receives only the rules file that changed, and a deleted one once', async () => {
    const { files, turn } = await agentDrive({
        [agentRules.path]: agentRules.content,
        [hausRules.path]: hausRules.content,
    });
    await turn(false);
    files.set(agentRules.path, '- Post release notes in #releases.\n');

    expect(await turn(true)).toBe(
        prompt(
            formatRulesBlock([{ ...agentRules, content: '- Post release notes in #releases.\n' }])
        )
    );
    expect(await turn(true)).toBe('Start.');
    files.delete(agentRules.path);
    expect(await turn(true)).toBe(
        prompt(formatRulesBlock([{ content: null, path: agentRules.path }]))
    );
    expect(await turn(true)).toBe('Start.');
});

test('a crew Task reads the Haus and Project rules and its Captain’s WORKER.md, and no memory', async () => {
    const workerRules = {
        content: '- Open a draft pull request.\n',
        path: 'agents/blippy/WORKER.md',
    };
    const { server, turn } = await agentDrive(
        {
            'agents/blippy/MEMORY.md': '# Memory\n- Captain only.\n',
            [agentRules.path]: '- Captain only.\n',
            [hausRules.path]: hausRules.content,
            [workerRules.path]: workerRules.content,
        },
        {
            idleCompaction: false,
            kind: 'task',
            memoryPath: null,
            rulePaths: [hausRules.path, projectRules.path, workerRules.path],
            task: {
                captainHandle: 'blippy',
                driveFolders: ['agents/blippy/reports/k3mq7xta'],
                issues: [],
                repo: null,
                shortId: 'k3mq7xta',
                title: 'Rotate the signing key',
            },
            warmIdleMs: taskWarmIdleMs,
        }
    );

    expect(await turn(false)).toBe(prompt(formatRulesBlock([hausRules, workerRules])));
    expect(drivePaths(server)).toEqual(
        [hausRules.path, workerRules.path, projectRules.path].toSorted()
    );
});

function drivePaths(server: ServerStandIn) {
    return server.requests
        .filter((request) => request.path.startsWith('/api/agent/artifacts/by-path'))
        .map((request) =>
            request.authorization === `Bearer ${runCredential}`
                ? decodeURIComponent(request.path.split('path=')[1] ?? '')
                : `unauthorized ${request.path}`
        )
        .toSorted();
}

async function agentDrive(initial: Record<string, string>, session?: RunnerSessionPolicy) {
    const files = new Map(Object.entries(initial));
    const server = serverStandIn(driveRoutes('blippy', files, 'PROD', session));
    const agentDir = await mkdtemp(join(tmpdir(), 'haus-runner-rules-'));
    cleanups.push(() => rm(agentDir, { force: true, recursive: true }));
    return { files, server, turn: (isResume: boolean) => runnerTurn(server, agentDir, isResume) };
}

async function runnerTurn(server: ServerStandIn, agentDir: string, isResume: boolean) {
    const context = await readAgentContext({
        authority: { agentId: 'agt_1', runCredential, runId: 'run_1', serverUrl: server.url },
        log: (line) => {
            throw new Error(line);
        },
    });
    const session = resolveTurnSession(await readAgentSession(agentDir), {
        generation: 1,
        harness: 'claude-agent-sdk',
        modelId: 'claude-opus-4-5',
    });
    const memoryPlan = planMemoryDelivery({
        content: context.memory,
        isResume,
        receipt: session.deliveredMemoryDigest,
    });
    const rules = planRulesDelivery({
        files: context.rules,
        isResume,
        receipts: session.deliveredRuleDigests,
    });
    await writeAgentSession(
        agentDir,
        sessionAfterTurn({
            memory: memoryPlan,
            nativeSessionId: 'native-1',
            outcome: 'completed',
            rules,
            session,
            turn: { bootstrapFingerprint: 'boot', compacted: false },
        })
    );
    return composeTurnPrompt({
        memoryBlock: memoryPlan.block,
        rulesBlock: rules.block,
        skillNotice: context.skillNotice,
        turnContent: 'Start.',
    });
}
