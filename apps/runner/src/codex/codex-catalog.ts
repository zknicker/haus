import * as z from 'zod';
import { codexBinary } from './codex-binary.ts';

const modelSchema = z.looseObject({
    base_instructions: z.string().min(1),
    context_window: z.number().int().positive(),
    effective_context_window_percent: z.number().positive().max(100),
    slug: z.string(),
});

const catalogSchema = z.looseObject({ models: z.array(modelSchema) });

const compactAtShare = 0.9;
const keptOutputBytes = 64 * 1024;

const scriptedToolText = [
    [
        'in one functions.exec using await Promise.allSettled([...])',
        'as parallel tool calls in one response',
    ],
    [
        'When calling `functions.exec`, parallelize independent tool calls by awaiting Promises.',
        'Make independent tool calls in parallel, in one response.',
    ],
    ['Filter `ALL_TOOLS` by name or description to find relevant tools. ', ''],
] as const;

let bundled: ReturnType<typeof readBundled> | null = null;

export async function codexModel(modelId: string, env: Record<string, string>) {
    bundled ??= readBundled(env).catch((error: unknown) => {
        bundled = null;
        throw error;
    });
    const catalog = await bundled;
    const model = catalog.models.find((candidate) => candidate.slug === modelId);
    if (!model) {
        throw new Error(`Codex does not know the model ${modelId}.`);
    }
    const direct = withHausTools(model);
    return {
        baseInstructions: direct.base_instructions,
        catalog: JSON.stringify({ ...catalog, models: [direct] }),
        compactAtTokens: Math.floor(model.context_window * compactAtShare),
        contextWindow: Math.floor(
            (model.context_window * model.effective_context_window_percent) / 100
        ),
    };
}

function withHausTools(model: z.infer<typeof modelSchema>) {
    return {
        ...withDirectToolText(model),
        apply_patch_tool_type: null,
        experimental_supported_tools: [],
        multi_agent_version: 'disabled',
        shell_type: 'disabled',
        tool_mode: 'direct',
        truncation_policy: { limit: keptOutputBytes, mode: 'bytes' },
        use_responses_lite: false,
    };
}

function withDirectToolText(model: z.infer<typeof modelSchema>) {
    const text = scriptedToolText.reduce(
        (json, [scripted, replacement]) => json.replaceAll(scripted, replacement),
        JSON.stringify(model)
    );
    return modelSchema.parse(JSON.parse(text));
}

async function readBundled(env: Record<string, string>) {
    const child = Bun.spawn([codexBinary(), 'debug', 'models', '--bundled'], {
        env,
        stderr: 'ignore',
        stdout: 'pipe',
    });
    return catalogSchema.parse(JSON.parse(await new Response(child.stdout).text()));
}
