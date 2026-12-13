import { expect, test } from 'bun:test';
import { compileMentionSubmission } from './mention-text.ts';

test('compiles every current mention kind into durable content', () => {
    const content = 'Use agent-browser Computer Use Chrome specs/mentions.md components/ui';
    const inputs = [
        {
            id: 'skill://agent-browser',
            kind: 'skill' as const,
            label: 'Agent Browser',
            projection: 'skill-activation' as const,
            text: 'agent-browser',
        },
        {
            id: 'plugin://computer-use@openai-bundled',
            kind: 'plugin' as const,
            label: 'Computer Use',
            projection: 'capability-reference' as const,
            text: 'Computer Use',
        },
        {
            id: 'app://computer-use/com.google.Chrome',
            kind: 'app' as const,
            label: 'Chrome',
            metadata: { bundleId: 'com.google.Chrome' },
            projection: 'capability-reference' as const,
            text: 'Chrome',
        },
        {
            id: '/repo/specs/mentions.md',
            kind: 'file' as const,
            label: 'specs/mentions.md',
            projection: 'path-reference' as const,
            text: 'specs/mentions.md',
        },
        {
            id: '/repo/apps/website/src/components/ui',
            kind: 'directory' as const,
            label: 'components/ui',
            projection: 'path-reference' as const,
            text: 'components/ui',
        },
    ].map((mention) => {
        const start = content.indexOf(mention.text);
        return {
            ...mention,
            end: start + mention.text.length,
            start,
        };
    });
    const compiled = compileMentionSubmission(content, inputs);

    expect(compiled).toEqual({
        content:
            'Use [$agent-browser](skill://agent-browser) [@Computer Use](plugin://computer-use@openai-bundled) [@Chrome](app://computer-use/com.google.Chrome) [specs/mentions.md](/repo/specs/mentions.md) [components/ui](/repo/apps/website/src/components/ui)',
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
            {
                end: 97,
                id: 'plugin://computer-use@openai-bundled',
                kind: 'plugin',
                label: 'Computer Use',
                projection: 'capability-reference',
                start: 44,
                text: '[@Computer Use](plugin://computer-use@openai-bundled)',
            },
            {
                end: 145,
                id: 'app://computer-use/com.google.Chrome',
                kind: 'app',
                label: 'Chrome',
                metadata: { bundleId: 'com.google.Chrome' },
                projection: 'capability-reference',
                start: 98,
                text: '[@Chrome](app://computer-use/com.google.Chrome)',
            },
            {
                end: 190,
                id: '/repo/specs/mentions.md',
                kind: 'file',
                label: 'specs/mentions.md',
                projection: 'path-reference',
                start: 146,
                text: '[specs/mentions.md](/repo/specs/mentions.md)',
            },
            {
                end: 244,
                id: '/repo/apps/website/src/components/ui',
                kind: 'directory',
                label: 'components/ui',
                projection: 'path-reference',
                start: 191,
                text: '[components/ui](/repo/apps/website/src/components/ui)',
            },
        ],
    });
});
