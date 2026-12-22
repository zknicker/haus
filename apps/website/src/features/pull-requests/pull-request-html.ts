import type * as React from 'react';
import type Markdown from 'react-markdown';
import { defaultRehypePlugins } from 'streamdown';

type RehypePlugins = NonNullable<React.ComponentProps<typeof Markdown>['rehypePlugins']>;

export function pullRequestHtmlPlugins(html: string) {
    const insertHtml = () => (tree: { children: unknown[] }) => {
        tree.children = [{ type: 'raw', value: html }];
    };
    return [insertHtml, defaultRehypePlugins.raw, sanitizeWithVideo] as RehypePlugins;
}

interface SanitizeSchema {
    attributes: Record<string, unknown[]>;
    tagNames: string[];
}

const [sanitize, schema] = defaultRehypePlugins.sanitize as [unknown, SanitizeSchema];

const sanitizeWithVideo = [
    sanitize,
    {
        ...schema,
        attributes: { ...schema.attributes, video: ['src'] },
        tagNames: [...schema.tagNames, 'video'],
    },
];
