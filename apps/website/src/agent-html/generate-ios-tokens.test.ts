import { describe, expect, test } from 'bun:test';
import {
    OUTPUT_PATH,
    renderSwiftSource,
    resolveTokens,
} from '../../../../scripts/agent-html-tokens/generate-ios-tokens.ts';
import { agentHtmlTokenNames } from './tokens.ts';

describe('agent-html iOS token snapshot', () => {
    test('the checked-in Swift table matches a fresh generation', async () => {
        const checkedIn = await Bun.file(OUTPUT_PATH).text();

        expect(checkedIn).toBe(renderSwiftSource());
    });

    test('every taught name resolves to a plain value in both schemes, and nothing else', () => {
        for (const scheme of ['dark', 'light'] as const) {
            const tokens = resolveTokens(scheme);

            expect(tokens.map((token) => token.name)).toEqual([
                ...agentHtmlTokenNames,
                '--chart-grid',
                '--chart-label',
            ]);
            expect(tokens.filter((token) => /\b(var|calc|min|max)\(/u.test(token.value))).toEqual(
                []
            );
        }
    });
});
