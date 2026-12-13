import { describe, expect, it } from 'bun:test';
import { compileMentionSubmission } from './mention-text.ts';

describe('serializing mention text', () => {
    it('serializes a selected human with a display label and immutable user target', () => {
        expect(
            compileMentionSubmission('@Ada Lovelace', [
                {
                    end: 13,
                    id: 'user://usr_ada',
                    kind: 'user',
                    label: 'Ada Lovelace',
                    projection: 'user-reference',
                    start: 0,
                    text: '@Ada Lovelace',
                },
            ]).content
        ).toBe('[@Ada Lovelace](user://usr_ada)');
    });

    it('compiles visible mention chips into markdown links for submission', () => {
        expect(
            compileMentionSubmission('launch Hatch Pet', [
                {
                    end: 16,
                    id: 'skill://hatch-pet',
                    kind: 'skill',
                    label: 'Hatch Pet',
                    projection: 'skill-activation',
                    start: 7,
                    text: 'Hatch Pet',
                },
            ])
        ).toEqual({
            content: 'launch [$Hatch Pet](skill://hatch-pet)',
            mentions: [
                {
                    end: 38,
                    id: 'skill://hatch-pet',
                    kind: 'skill',
                    label: 'Hatch Pet',
                    projection: 'skill-activation',
                    start: 7,
                    text: '[$Hatch Pet](skill://hatch-pet)',
                },
            ],
        });
    });

    it('compiles skill markdown with the raw skill text instead of the display label', () => {
        expect(
            compileMentionSubmission('use agent-browser', [
                {
                    end: 17,
                    id: 'skill://agent-browser',
                    kind: 'skill',
                    label: 'Agent Browser',
                    projection: 'skill-activation',
                    start: 4,
                    text: 'agent-browser',
                },
            ])
        ).toEqual({
            content: 'use [$agent-browser](skill://agent-browser)',
            mentions: [
                {
                    end: 43,
                    id: 'skill://agent-browser',
                    kind: 'skill',
                    label: 'Agent Browser',
                    projection: 'skill-activation',
                    start: 4,
                    text: '[$agent-browser](skill://agent-browser)',
                },
            ],
        });
    });

    it('compiles agent mentions as explicit rich links', () => {
        const compiled = compileMentionSubmission('@Planner please review this', [
            {
                end: 8,
                id: 'agent://agent%3Aplanner',
                kind: 'agent',
                label: 'Planner',
                projection: 'agent-reference',
                start: 0,
                text: '@Planner',
            },
        ]);

        expect(compiled).toEqual({
            content: '[@Planner](agent://agent%3Aplanner) please review this',
            mentions: [
                {
                    end: 35,
                    id: 'agent://agent%3Aplanner',
                    kind: 'agent',
                    label: 'Planner',
                    projection: 'agent-reference',
                    start: 0,
                    text: '[@Planner](agent://agent%3Aplanner)',
                },
            ],
        });
    });

    it('compiles a selected channel with a # prefix and immutable chat target', () => {
        expect(
            compileMentionSubmission('go to #product', [
                {
                    end: 14,
                    id: 'chat://cht_product',
                    kind: 'chat',
                    label: 'product',
                    projection: 'chat-reference',
                    start: 6,
                    text: '#product',
                },
            ]).content
        ).toBe('go to [#product](chat://cht_product)');
    });

    it('compiles app, plugin, file, and directory mentions with spec markdown', () => {
        const cases = [
            {
                content: 'Use Computer Use',
                expectedContent: 'Use [@Computer Use](plugin://computer-use@openai-bundled)',
                expectedText: '[@Computer Use](plugin://computer-use@openai-bundled)',
                id: 'plugin://computer-use@openai-bundled',
                kind: 'plugin' as const,
                label: 'Computer Use',
                projection: 'capability-reference' as const,
                text: 'Computer Use',
            },
            {
                content: 'Open Chrome',
                expectedContent: 'Open [@Chrome](app://computer-use/com.google.Chrome)',
                expectedText: '[@Chrome](app://computer-use/com.google.Chrome)',
                id: 'app://computer-use/com.google.Chrome',
                kind: 'app' as const,
                label: 'Chrome',
                metadata: { bundleId: 'com.google.Chrome' },
                projection: 'capability-reference' as const,
                text: 'Chrome',
            },
            {
                content: 'Read specs/mentions.md',
                expectedContent: 'Read [specs/mentions.md](/repo/specs/mentions.md)',
                expectedText: '[specs/mentions.md](/repo/specs/mentions.md)',
                id: '/repo/specs/mentions.md',
                kind: 'file' as const,
                label: 'specs/mentions.md',
                projection: 'path-reference' as const,
                text: 'specs/mentions.md',
            },
            {
                content: 'Inspect apps/website/src/components/ui',
                expectedContent:
                    'Inspect [apps/website/src/components/ui](/repo/apps/website/src/components/ui)',
                expectedText:
                    '[apps/website/src/components/ui](/repo/apps/website/src/components/ui)',
                id: '/repo/apps/website/src/components/ui',
                kind: 'directory' as const,
                label: 'apps/website/src/components/ui',
                projection: 'path-reference' as const,
                text: 'apps/website/src/components/ui',
            },
        ];

        for (const testCase of cases) {
            const start = testCase.content.indexOf(testCase.text);
            const result = compileMentionSubmission(testCase.content, [
                {
                    end: start + testCase.text.length,
                    id: testCase.id,
                    kind: testCase.kind,
                    label: testCase.label,
                    metadata: testCase.metadata,
                    projection: testCase.projection,
                    start,
                    text: testCase.text,
                },
            ]);

            expect(result).toEqual({
                content: testCase.expectedContent,
                mentions: [
                    {
                        end: start + testCase.expectedText.length,
                        id: testCase.id,
                        kind: testCase.kind,
                        label: testCase.label,
                        metadata: testCase.metadata,
                        projection: testCase.projection,
                        start,
                        text: testCase.expectedText,
                    },
                ],
            });
        }
    });
});
