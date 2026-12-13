import type { ImageGeneration, ImageGenerationCost } from '@haus/api';

export function formatImageGenerationCost(cost: ImageGenerationCost) {
    const amount = formatUsd(cost.usd);
    return cost.basis === 'estimate' ? `~${amount}` : amount;
}

function formatUsd(usd: number) {
    if (usd >= 0.1) {
        return `$${usd.toFixed(2)}`;
    }
    if (usd > 0 && usd < 0.001) {
        return '<$0.001';
    }
    const fixed = usd.toFixed(3);
    return `$${fixed.endsWith('0') ? fixed.slice(0, -1) : fixed}`;
}

export function formatElapsed(ms: number) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    if (seconds < 60) {
        return `${seconds}s`;
    }
    return `${Math.floor(seconds / 60)}m ${String(seconds % 60).padStart(2, '0')}s`;
}

export interface ImageGenerationFooter {
    readonly facts: string;
    readonly live: boolean;
    readonly model: string;
    readonly status: 'generating' | null;
}

export function imageGenerationFooter(generation: ImageGeneration, nowMs: number) {
    const model = generation.modelDisplayName;
    const { result } = generation;
    switch (result.state) {
        case 'pending':
        case 'generating':
            return {
                facts: formatElapsed(nowMs - Date.parse(generation.createdAt)),
                live: true,
                model,
                status: 'generating',
            } satisfies ImageGenerationFooter;
        case 'ready':
            return {
                facts: `${result.resolution} · ${formatImageGenerationCost(result.cost)}`,
                live: false,
                model,
                status: null,
            } satisfies ImageGenerationFooter;
        case 'failed':
            return {
                facts: result.cost
                    ? `Didn't render · ${formatImageGenerationCost(result.cost)}`
                    : "Didn't render",
                live: false,
                model,
                status: null,
            } satisfies ImageGenerationFooter;
        default:
            return assertNever(result);
    }
}

export function imageGenerationFilename(generation: ImageGeneration, mediaType?: string) {
    const subtype = mediaType?.split(';')[0]?.split('/')[1]?.trim();
    const extension =
        subtype === 'jpeg' ? 'jpg' : subtype && /^[a-z0-9]{2,5}$/u.test(subtype) ? subtype : 'png';
    return `${generation.id}.${extension}`;
}

export function imageGenerationLabel(generation: ImageGeneration) {
    const { state } = generation.result;
    if (state === 'failed') {
        return `Image generation failed: ${generation.modelDisplayName}`;
    }
    return state === 'ready'
        ? `Generated image: ${generation.modelDisplayName}`
        : `Generating image: ${generation.modelDisplayName}`;
}

function assertNever(value: never): never {
    throw new Error(`Unhandled image generation state: ${JSON.stringify(value)}`);
}
