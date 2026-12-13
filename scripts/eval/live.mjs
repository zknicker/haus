import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { resolveAgentTarget } from '../agent-tests/provisioner.mjs';
import { sweepAgentTestLeftovers } from '../agent-tests/sweep.mjs';
import { createEvalHarness } from '../eval-harness.mjs';
import { parseEvalArgs, schedule } from './args.mjs';
import { prepareBaseline, revision } from './baseline.mjs';
import { reviewCard } from './grade.mjs';
import { observe } from './observe.mjs';
import { bootStack, stopStack } from './stack.mjs';

const dir = process.argv[2];
const options = parseEvalArgs(process.argv.slice(3));
if (!options.name || path.dirname(dir) !== path.resolve('.context/evals', options.name)) {
    throw new Error('Run through bun run eval.');
}
const active = new Map();
const evidence = { options, trials: [], revisions: { change: revision() } };
const slots = schedule(options);
await mkdir(dir, { recursive: true, mode: 0o700 });
console.log('Evidence', dir);
let comparison;
let stopping = false;
async function shutdown() {
    if (stopping) {
        return;
    }
    stopping = true;
    for (const { stack, harness } of active.values()) {
        await harness?.cleanup().catch((error) => {
            evidence.cleanup = error.message;
            console.error('Cleanup failed', error.message);
        });
        const result = await stopStack(stack);
        if (result.leftovers.length || !result.cleanStop) {
            evidence.cleanup = result;
        }
    }
    if (!evidence.cleanup) {
        comparison?.remove();
    }
}
process.once('SIGINT', () => void shutdown().finally(() => process.exit(130)));
process.once('SIGTERM', () => void shutdown().finally(() => process.exit(143)));

async function prepare(build) {
    const baseline = build === 'baseline' ? prepareBaseline(options.baseline) : null;
    const root = baseline?.root ?? process.cwd();
    if (baseline) {
        comparison = baseline.temp;
        evidence.revisions.baseline = baseline.sha;
    }
    const checkout = createHash('sha256').update(process.cwd()).digest('hex').slice(0, 8);
    const stackId = ['eval', checkout, options.name, build].join('-');
    const stack = await bootStack({ logFile: path.join(dir, build + '.log'), root, stackId });
    const entry = { stack };
    active.set(build, entry);
    process.env.HAUS_DEV_STACK_ID = stackId;
    entry.harness = await createEvalHarness({ evalName: 'eval', repositoryRoot: root });
    const swept = await sweepAgentTestLeftovers(entry.harness);
    if (swept.failures.length) {
        throw new Error('Could not clear prior eval state');
    }
    const target = await resolveAgentTarget(entry.harness);
    return target.runtimeId + '/' + target.modelId;
}

async function save() {
    const cards = evidence.trials
        .filter((t) => !t.blocked)
        .map(reviewCard)
        .sort((a, b) => a.id.localeCompare(b.id));
    for (const [file, value] of [
        ['evidence', evidence],
        ['review', cards],
    ]) {
        await writeFile(path.join(dir, file + '.json'), JSON.stringify(value, null, 2), {
            mode: 0o600,
        });
    }
}
try {
    for (const key of ['HAUS_DEV_PORT_BASE', 'HAUS_SERVER_PORT', 'HAUS_WEBSITE_PORT']) {
        delete process.env[key];
    }
    if (options.model) {
        process.env.HAUS_AGENT_TESTS_MODEL = options.model;
    }
    const model = await prepare('change');
    if (options.baseline && (await prepare('baseline')) !== model) {
        throw new Error('Different models resolved across builds');
    }
    for (const slot of slots) {
        const { harness, stack } = active.get(slot.build);
        process.env.HAUS_DEV_STACK_ID = stack.stackId;
        console.log('Running', slot.scenario, slot.build, slot.pass, model);
        const trial = await observe(harness, slot);
        evidence.trials.push(trial);
        await save();
        if (trial.blocked || trial.cleanup) {
            break;
        }
    }
} catch (error) {
    const blocked = String(error);
    console.error(blocked);
    evidence.setup = blocked;
} finally {
    await shutdown();
    await save();
}
