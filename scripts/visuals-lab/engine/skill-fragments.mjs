import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

export const skillDir = path.join(here, '../../../packages/agent-workspace/src/visuals-skill');

export const skillModules = [
    'design-system.md',
    'charts.md',
    'marks-and-anatomy.md',
    'interaction.md',
    'anti-patterns.md',
    'diagrams.md',
    'components.md',
    'pages.md',
    'icons.md',
];

export const fragmentFiles = (directory = skillDir) =>
    readdirSync(path.join(directory, 'fragments'))
        .filter((file) => file.endsWith('.md'))
        .sort();

export function extractFragment(markdown, file) {
    const lines = markdown.split('\n');
    const heading = /^#\s+(.+?)\s*$/mu.exec(markdown);
    const open = lines.findIndex((line) => line.trimEnd() === '```html');
    if (open === -1) {
        return null;
    }
    let end = open + 1;
    while (end < lines.length && lines[end].trimEnd() !== '```') {
        end += 1;
    }
    const html = lines.slice(open + 1, end).join('\n');
    return {
        html,
        kind: /^\s*<!doctype/iu.test(html) ? 'page' : 'visual',
        module: `fragments/${file}`,
        name: heading ? heading[1] : file.replace(/\.md$/u, ''),
        slug: file.replace(/\.md$/u, ''),
    };
}

export function readSkillFragments(directory = skillDir) {
    return fragmentFiles(directory)
        .map((file) =>
            extractFragment(readFileSync(path.join(directory, 'fragments', file), 'utf8'), file)
        )
        .filter((fragment) => fragment !== null);
}
