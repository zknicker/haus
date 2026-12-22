import type * as React from 'react';
import type Markdown from 'react-markdown';
import { defaultRehypePlugins } from 'streamdown';

type RehypePlugins = NonNullable<React.ComponentProps<typeof Markdown>['rehypePlugins']>;

export function pullRequestHtmlPlugins(html: string) {
    const insertHtml = () => (tree: HtmlNode) => {
        tree.children = [{ type: 'raw', value: html }];
    };
    return [
        insertHtml,
        defaultRehypePlugins.raw,
        () => fenceCode,
        sanitizeWithVideo,
        () => dropUnsafeMedia,
    ] as RehypePlugins;
}

interface HtmlNode {
    children?: HtmlNode[];
    properties?: Record<string, unknown>;
    tagName?: string;
    type: string;
    value?: string;
}

interface SanitizeSchema {
    attributes: Record<string, unknown[]>;
    tagNames: string[];
}

const [sanitize, schema] = defaultRehypePlugins.sanitize as [unknown, SanitizeSchema];
const themedPictures = new Set(['picture', 'source']);

const sanitizeWithVideo = [
    sanitize,
    {
        ...schema,
        attributes: { ...schema.attributes, video: ['src'] },
        tagNames: [...schema.tagNames.filter((name) => !themedPictures.has(name)), 'video'],
    },
];

function fenceCode(node: HtmlNode, parent?: HtmlNode) {
    if (node.tagName === 'pre') {
        const language = githubLanguage(parent);
        node.children = [
            {
                children: [{ type: 'text', value: textOf(node) }],
                properties: language ? { className: [`language-${language}`] } : {},
                tagName: 'code',
                type: 'element',
            },
        ];
        return;
    }
    for (const child of node.children ?? []) {
        fenceCode(child, node);
    }
}

function githubLanguage(parent: HtmlNode | undefined) {
    return [parent?.properties?.className]
        .flat()
        .join(' ')
        .match(/highlight-(?:source|text)-(\w+)/u)?.[1];
}

const textOf: (node: HtmlNode) => string = (node) =>
    node.value ?? (node.children ?? []).map(textOf).join('');

const allowedMedia: Record<string, (url: URL) => boolean> = {
    img: () => true,
    video: ({ hostname }) =>
        hostname === 'github.com' || hostname.endsWith('.githubusercontent.com'),
};

function dropUnsafeMedia(node: HtmlNode) {
    const isAllowed = allowedMedia[node.tagName ?? ''];
    if (isAllowed && node.properties) {
        const { src, ...withoutSource } = node.properties;
        const url = absoluteHttps(src);
        if (!(url && isAllowed(url))) {
            node.properties = withoutSource;
        }
    }
    for (const child of node.children ?? []) {
        dropUnsafeMedia(child);
    }
}

function absoluteHttps(src: unknown) {
    return typeof src === 'string' && /^https:\/\//iu.test(src) ? URL.parse(src) : null;
}
