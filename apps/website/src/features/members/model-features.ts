import type { ComputerModelFeature } from '@haus/api';

const featureLabels: Record<ComputerModelFeature, string> = {
    'image-generation': 'Image generation',
    subagents: 'Sub-agents',
};

const codexImageGenerationLabel = 'Image generation (ChatGPT paid plans)';

export function modelFeatureLabels(
    runtimeId: string,
    features: readonly ComputerModelFeature[] = []
): string[] {
    return features.map((feature) =>
        runtimeId === 'codex' && feature === 'image-generation'
            ? codexImageGenerationLabel
            : featureLabels[feature]
    );
}

export function modelFeatureDescription(
    runtimeId: string,
    features: readonly ComputerModelFeature[] = []
): string | undefined {
    return modelFeatureLabels(runtimeId, features).join(' · ') || undefined;
}
