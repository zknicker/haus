import { expect, test } from 'bun:test';
import { modelProviderFor } from '@haus/api';
import { runnerModelCatalog } from '../model-catalog.ts';
import { harnessFor } from './runtime-driver.ts';

test('every curated model runs on one harness', () => {
    const harnesses = runnerModelCatalog().map((family) => {
        const picked = new Set(
            family.models.map(({ id }) => {
                const provider = modelProviderFor(id);
                return provider && harnessFor({ provider });
            })
        );
        return `${family.label}: ${[...picked].join(', ')}`;
    });

    expect(harnesses).toEqual([
        'Claude: claude-agent-sdk',
        'ChatGPT: codex-app-server',
        'Gemini: antigravity',
    ]);
});
