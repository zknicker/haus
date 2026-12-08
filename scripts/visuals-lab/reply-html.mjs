import { createRequire } from 'node:module';
import path from 'node:path';
import { repoRoot } from './paths.mjs';

const { marked } = createRequire(path.join(repoRoot, 'apps/website/package.json'))('marked');

export const replyToHtml = (markdown) =>
    scrubHtml(marked.parse(stripVisualFences(markdown), { async: false, gfm: true }));

export const stripVisualFences = (markdown) => {
    const stripped = markdown.replaceAll(
        /^[ \t]*```(?:visual|page)\b[^\n]*\n[\s\S]*?^[ \t]*```[ \t]*(?:\n|$)/gmu,
        ''
    );
    const dangling = stripped.search(/^[ \t]*```(?:visual|page)\b/mu);
    return dangling === -1 ? stripped : stripped.slice(0, dangling);
};

function scrubHtml(html) {
    return html
        .replaceAll(/<script\b[\s\S]*?(?:<\/script\s*>|$)/giu, '')
        .replaceAll(/\son[a-z-]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/giu, '');
}
