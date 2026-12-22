import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { agentModelOptions } from './agent-model-options.ts';
import { ModelSearchList } from './agent-model-picker.tsx';

const options = agentModelOptions(
    [
        {
            id: 'claude-code',
            label: 'Claude',
            models: [{ contextWindow: 1_000_000, id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }],
        },
        {
            id: 'openrouter',
            label: 'OpenRouter',
            models: [{ id: 'moonshotai/kimi-k3.1-pro', label: 'Kimi K3.1 Pro' }],
        },
    ],
    [{ enabled: true, provider: 'claude' }]
);

const rows = [
    ...renderToStaticMarkup(
        <MemoryRouter initialEntries={['/s/dev/captain/agt_1']}>
            <Routes>
                <Route element={<ModelSearchList options={options} />} path="/s/:slug/*" />
            </Routes>
        </MemoryRouter>
    ).matchAll(/<(a|div)[^>]*role="option"[^>]*>.*?<\/\1>/gu),
].map(([markup]) => markup);

test('a model whose provider is not connected links to Settings Models', () => {
    const row = rows.find((markup) => markup.includes('Kimi K3.1 Pro'));

    expect(row).toContain('href="/s/dev/settings/models"');
    expect(row).not.toContain('aria-disabled');
});

test('a connected model is a choice, not a link', () => {
    const row = rows.find((markup) => markup.includes('Claude Opus 5.5'));

    expect(row).toStartWith('<div');
    expect(row).not.toContain('href=');
});
