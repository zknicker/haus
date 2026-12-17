import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { isFixture, pairs as reviewPairs } from '../../../apps/website/e2e/nova/gallery-pairs';
import { behaviorCheck, readChecks } from './checks';
import { productComponents, readInteractions } from './interactions';
import { readProof } from './proof';
import { report } from './report';
import { readPackage } from './source';
import { readUsage } from './usage';

const root = resolve(import.meta.dir, '../../..');
const output = join(root, 'experiments/haus-metal/.build/hero-catalog');
const storyTitle = /return\s*\{\s*"([^"]+)"/u;
const { values } = parseArgs({
    options: { proof: { type: 'string' } },
    strict: true,
});
const packages = ['@heroui/react', '@heroui-pro/react'].map((name) => readPackage(root, name));
const exports = packages.flatMap((entry) => entry.exports);
const usage = readUsage(root, exports);
const pages = readGalleryPages(root);
const product = productComponents(exports, usage.uses);
const run = readChecks(output);
const interactions = readInteractions(product, pages).map(({ group, ...interaction }) => ({
    ...interaction,
    check: behaviorCheck(run, group),
}));
let proof: ReturnType<typeof readProof> | undefined;
let evidenceError: unknown;
if (values.proof) {
    try {
        proof = readProof(
            root,
            output,
            values.proof,
            pages.flatMap((page) => page.pairs)
        );
    } catch (error) {
        evidenceError = error;
    }
}
const inventory = {
    schemaVersion: 2,
    packages,
    usage,
    product: product.map((entry) => entry.id),
    gallery: { pages, interactions, proof },
};
mkdirSync(output, { recursive: true });
writeFileSync(join(output, 'catalog.json'), `${JSON.stringify(inventory, null, 2)}\n`);
writeFileSync(join(output, 'index.html'), report(inventory, relative(output, root)));
console.log(`HeroUI catalog: ${join(output, 'index.html')}`);
console.log(
    `${exports.length} runtime exports, ${usage.imports.length} named imports, ${usage.uses.length} static uses, ${pages.length} Gallery pages, ${usage.unresolved.length} unresolved source sites`
);
console.log(
    `${product.length} product families in ${interactions.length} interaction groups${proof ? ` · Run ${proof.runId} with ${proof.captures.length} paired captures` : ''}`
);
if (evidenceError) {
    console.error(evidenceError instanceof Error ? evidenceError.message : String(evidenceError));
}
if (usage.unresolved.length > 0 || evidenceError) {
    process.exitCode = 1;
}

export type Inventory = typeof inventory;

function readGalleryPages(repo: string) {
    const stories = new Bun.Glob('experiments/haus-metal/gallery/features/*/story.odin');
    const file = 'apps/website/e2e/nova/gallery-pairs.ts';
    const lines = readFileSync(join(repo, file), 'utf8').split('\n');
    const pairs = reviewPairs.map(([key, page, interaction]) => ({
        key,
        page,
        interaction,
        isFixture: isFixture(key),
        location: {
            file,
            line: lines.findIndex((line) => line.includes(`'${key}'`)) + 1,
            column: 1,
        },
    }));
    const storiesByPage = Array.from(stories.scanSync({ cwd: repo }))
        .sort()
        .map((file) => {
            const lines = readFileSync(join(repo, file), 'utf8').split('\n');
            const line = lines.findIndex((text) => storyTitle.test(text));
            const title = line >= 0 ? storyTitle.exec(lines[line]!)?.[1] : undefined;
            if (!title) {
                throw new Error(`Could not read Gallery story title from ${file}`);
            }
            return {
                title,
                location: { file, line: line + 1, column: 1 },
                pairs: pairs.filter((pair) => pair.page === title),
            };
        });
    const keys = new Set<string>();
    for (const pair of pairs) {
        if (
            keys.has(pair.key) ||
            !pair.location.line ||
            !storiesByPage.some(({ title }) => title === pair.page)
        ) {
            throw new Error(`Unknown or duplicate Gallery comparison: ${pair.page} / ${pair.key}`);
        }
        keys.add(pair.key);
    }
    return storiesByPage;
}
