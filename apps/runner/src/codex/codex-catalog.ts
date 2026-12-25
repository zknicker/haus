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
    return {
        baseInstructions: model.base_instructions,
        catalog: JSON.stringify({ ...catalog, models: [withoutRunnerTools(model)] }),
        compactAtTokens: Math.floor(model.context_window * compactAtShare),
        contextWindow: Math.floor(
            (model.context_window * model.effective_context_window_percent) / 100
        ),
    };
}

function withoutRunnerTools(model: z.infer<typeof modelSchema>) {
    return {
        ...model,
        apply_patch_tool_type: null,
        experimental_supported_tools: [],
        multi_agent_version: 'disabled',
        shell_type: 'disabled',
    };
}

async function readBundled(env: Record<string, string>) {
    const child = Bun.spawn([codexBinary(), 'debug', 'models', '--bundled'], {
        env,
        stderr: 'ignore',
        stdout: 'pipe',
    });
    return catalogSchema.parse(JSON.parse(await new Response(child.stdout).text()));
}
