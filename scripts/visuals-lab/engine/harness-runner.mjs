import path from 'node:path';
import { createHarnesses } from '../../../apps/runner/src/turn/harnesses.ts';
import { harnessFor } from '../../../apps/runner/src/turn/runtime-driver.ts';
import { openLabConnection } from './lab-connection.mjs';
import { createLabTools } from './lab-tools.mjs';

export async function createHarnessRunner({
    agentId,
    agentsRoot,
    instructions,
    modelId,
    reasoningEffort,
    repositoryRoot,
    runnerRoot,
    skillListing,
}) {
    const login = await openLabConnection({ modelId, repositoryRoot });
    const harnesses = createHarnesses({
        agentBusy: () => false,
        book: login.book,
        config: {
            dataDir: runnerRoot,
            maxAntigravity: 1,
            maxClaude: 1,
            maxCodex: 1,
            maxWarm: 1,
        },
        link: login.link,
        log: (line) => process.stderr.write(`${line}\n`),
    });
    const harness = harnessFor({ modelId, provider: login.connection.provider });
    const runId = crypto.randomUUID();
    const driver = harnesses.factory({
        agentDir: path.join(runnerRoot, agentId),
        agentId,
        connection: login.connection,
        harness,
        instructions,
        modelId,
        reasoningEffort,
        runId,
        sessionGeneration: 1,
        skillListing,
        tools: createLabTools({ agentId, agentsRoot, runId }),
    });

    return {
        connectionLabel: login.connection.label,
        dispose: async () => {
            await harnesses.close();
            await login.close();
        },
        harness,
        runTurn: ({ prompt, timeoutMs }) => runTurn({ driver, prompt, timeoutMs }),
    };
}

async function runTurn({ driver, prompt, timeoutMs }) {
    const signal = AbortSignal.timeout(timeoutMs);
    const session = await driver.openSession({
        resumeFrom: undefined,
        sessionId: crypto.randomUUID(),
        signal,
    });
    const trace = [];
    const failures = [];
    let text = '';
    let usage = null;
    let streamError = null;
    try {
        const turn = await session.startTurn({ prompt, signal });
        for await (const event of turn.events) {
            if (event.type === 'tool-call') {
                trace.push({
                    at: new Date().toISOString(),
                    input: JSON.stringify(event.input ?? null).slice(0, 400),
                    name: event.toolName,
                });
            } else if (event.type === 'text-delta') {
                text += event.text;
            } else if (event.type === 'turn-finish') {
                usage = event.usage;
            } else if (event.type === 'session-failure') {
                failures.push(`${event.severity} ${event.category}: ${event.title}`);
                if (event.severity === 'error' || event.category === 'access') {
                    streamError ??= new Error(event.title);
                }
            } else if (event.type === 'error') {
                streamError ??= event.error;
            } else if (event.type === 'abort') {
                streamError ??= new Error(`turn timed out after ${timeoutMs}ms`);
            }
        }
        await turn.settle();
        if (streamError) {
            throw streamError;
        }
        return { costUsd: null, stderr: failures.join('\n'), text, trace, usage };
    } finally {
        await session.destroy();
    }
}
