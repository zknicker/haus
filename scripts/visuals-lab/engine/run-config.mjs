import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerModelCatalog } from '../../../apps/runner/src/model-catalog.ts';
import { stampFor } from '../paths.mjs';
import { visualsBattery } from './prompts.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

export const assert = (condition, message) => {
    if (!condition) {
        process.stderr.write(`${message}\n`);
        process.exit(2);
    }
};

export const resolveRunConfig = () => {
    const [runtimeId, modelId] = parseModelFlag(flagValue('--model'));
    const reasoningEffort = flagValue('--reasoning') ?? 'medium';
    assert(
        ['high', 'low', 'medium'].includes(reasoningEffort),
        `--reasoning expects low, medium or high; received ${reasoningEffort}`
    );
    const width = Number(flagValue('--width') ?? 736);
    assert(Number.isFinite(width) && width > 0, '--width expects a positive number');
    const skillDirFlag = flagValue('--skill-dir');
    const onlyFilter = flagValue('--only');
    const items = selectItems(onlyFilter);
    assert(items.length > 0, `--only ${onlyFilter} matched no battery items`);

    const family = runnerModelCatalog().find((candidate) => candidate.id === runtimeId);
    assert(
        family?.models.some((model) => model.id === modelId),
        `${runtimeId}/${modelId} is not in the runner's model catalog (apps/runner/src/model-catalog.ts)`
    );

    const stamp = stampFor();
    const runLabel = `${runtimeId}/${modelId}-${reasoningEffort}`;
    const outDirFlag = flagValue('--out-dir');
    return {
        items,
        modelId,
        outDir: outDirFlag
            ? path.resolve(outDirFlag)
            : path.join(here, '../results', `${stamp}-${slugify(runLabel)}`),
        reasoningEffort,
        runLabel,
        runtimeId,
        skillDir: skillDirFlag ? path.resolve(skillDirFlag) : null,
        stamp,
        width,
    };
};

export function selectItems(onlyFilter, battery = visualsBattery) {
    if (!onlyFilter) {
        return battery;
    }
    const exact = battery.filter((item) => item.slug === onlyFilter);
    return exact.length > 0 ? exact : battery.filter((item) => item.slug.includes(onlyFilter));
}

function parseModelFlag(value) {
    assert(value, 'pass --model <runtime>/<model>, e.g. --model gemini/gemini-4-neon');
    const separator = value.indexOf('/');
    assert(separator > 0, `--model expects <runtime>/<model>; received ${value}`);
    return [value.slice(0, separator), value.slice(separator + 1)];
}

function slugify(value) {
    return value.replaceAll(/[^a-zA-Z0-9.-]+/gu, '-');
}

function flagValue(name) {
    const index = process.argv.indexOf(name);
    return index === -1 ? null : (process.argv[index + 1] ?? null);
}
