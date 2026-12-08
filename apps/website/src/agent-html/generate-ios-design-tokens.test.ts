import { describe, expect, test } from 'bun:test';
import { agentColorPresets } from '@haus/api';
import {
    AGENT_COLOR_OUTPUT_PATH,
    DESIGN_OUTPUT_PATH,
    hausUITokens,
    renderAgentColorSwiftSource,
    renderDesignSwiftSource,
    resolveDesignTokens,
} from '../../../../scripts/agent-html-tokens/generate-ios-design-tokens.ts';

describe('HausUI iOS design token snapshot', () => {
    test('the checked-in Swift files match a fresh generation', async () => {
        expect(await Bun.file(DESIGN_OUTPUT_PATH).text()).toBe(renderDesignSwiftSource());
        expect(await Bun.file(AGENT_COLOR_OUTPUT_PATH).text()).toBe(renderAgentColorSwiftSource());
    });

    test('every declared token resolves in both schemes', () => {
        const resolved = resolveDesignTokens();

        expect(resolved.map((token) => token.name)).toEqual(
            hausUITokens.map((token) => token.name)
        );
        for (const token of resolved) {
            for (const value of [token.dark, token.light]) {
                expect(value).not.toContain('var(');
                expect(value).not.toContain('calc(');
            }
        }
    });

    test('the tiers the kit derives from hold their desktop values', () => {
        const byName = new Map(resolveDesignTokens().map((token) => [token.name, token]));

        expect(byName.get('--radius')?.dark).toBe('0.375rem');
        expect(byName.get('--text-base')?.dark).toBe('14px');
        expect(byName.get('--separator')?.light).toBe('#00000017');
    });

    test('every Agent colour preset is emitted in order', () => {
        const swift = renderAgentColorSwiftSource();
        const emitted = [...swift.matchAll(/hex: "(#[0-9a-f]{6})"/g)].map((match) => match[1]);

        expect(emitted).toEqual(agentColorPresets.map((preset) => preset.color));
    });
});
