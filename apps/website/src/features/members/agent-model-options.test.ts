import { expect, test } from 'bun:test';
import type { ComputerRuntime } from '@haus/api';
import {
    agentModelOptions,
    agentModelSections,
    contextWindowLabel,
} from './agent-model-options.ts';

const catalog: ComputerRuntime[] = [
    {
        id: 'claude-code',
        label: 'Claude',
        models: [{ contextWindow: 1_000_000, id: 'claude-opus-5-5', label: 'Claude Opus 5.5' }],
    },
    {
        id: 'gemini',
        label: 'Gemini',
        models: [
            { contextWindow: 1_048_576, id: 'gemini-4-neon', label: 'Neon' },
            { contextWindow: 1_048_576, id: 'gemini-4-argon', label: 'Argon' },
        ],
    },
];

test('models of providers without an enabled connection are offered but not connected', () => {
    const options = agentModelOptions(catalog, [
        { enabled: true, provider: 'claude' },
        { enabled: false, provider: 'gemini' },
    ]);

    expect(options.map((option) => [option.key, option.connected])).toEqual([
        ['claude-code::claude-opus-5-5', true],
        ['gemini::gemini-4-neon', false],
        ['gemini::gemini-4-argon', false],
    ]);
    expect(agentModelOptions(catalog, null).every((option) => option.connected)).toBe(true);
});

test('a model no provider serves is never offered', () => {
    const grok = {
        id: 'grok-build',
        label: 'Grok Build',
        models: [{ id: 'grok-4.7', label: 'Grok 4.7' }],
    } satisfies ComputerRuntime;
    expect(agentModelOptions([grok, ...catalog], null)).toEqual(agentModelOptions(catalog, null));
});

test('sections group by provider in catalog order, or list every model by name', () => {
    const options = agentModelOptions(catalog, null);

    expect(
        agentModelSections(options, 'provider').map((section) => [
            section.title,
            section.options.map((option) => option.label),
        ])
    ).toEqual([
        ['Claude', ['Claude Opus 5.5']],
        ['Gemini', ['Neon', 'Argon']],
    ]);
    expect(
        agentModelSections(options, 'flat').map((section) => [
            section.title,
            section.options.map((option) => option.label),
        ])
    ).toEqual([[null, ['Argon', 'Claude Opus 5.5', 'Neon']]]);
});

test('context windows read in thousands or millions of tokens', () => {
    expect([1_000_000, 1_048_576, 272_000, 262_144].map(contextWindowLabel)).toEqual([
        '1M',
        '1M',
        '272K',
        '262K',
    ]);
});
