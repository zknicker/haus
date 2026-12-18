import { execFileSync } from 'node:child_process';
import { createHash, type Hash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pairs } from './gallery-pairs.ts';

const rootPath = fileURLToPath(new URL('../../../../', import.meta.url));
const galleryPath = 'experiments/haus-metal';
const sha256 = /^[a-f0-9]{64}$/u;
const distributed = /\.(?:[cm]?js|css)$/u;

const files = [
    'bun.lock',
    'apps/website/index.html',
    'apps/website/package.json',
    'apps/website/vite-app-build.ts',
    'apps/website/vite.config.ts',
    'apps/website/e2e/nova/background.cjs',
    'apps/website/e2e/nova/controls.html',
    'apps/website/e2e/nova/controls.tsx',
    'apps/website/e2e/nova/gallery-controls.ts',
    'apps/website/e2e/nova/gallery-corners.ts',
    'apps/website/e2e/nova/gallery-fingerprint.ts',
    'apps/website/e2e/nova/gallery-pairs.ts',
    'apps/website/e2e/nova/gallery-picker-review.ts',
    'apps/website/e2e/nova/gallery-report.ts',
    'apps/website/e2e/nova/gallery-search.ts',
    'apps/website/e2e/nova/gallery-stickers.ts',
    'apps/website/e2e/nova/gallery.spec.ts',
    'apps/website/e2e/nova/journey.ts',
];
const trees = [
    'apps/website/src',
    'apps/website/public',
    'apps/website/electron',
    'apps/website/e2e/support',
    'apps/server/src',
    'packages/haus-api/src',
    'packages/haus-sdk/src',
];
const heroPackages = ['@heroui/react', '@heroui-pro/react', '@heroui/styles'];

export function galleryReviewFingerprint(root = rootPath, requireBuiltGallery = false) {
    const galleryDirectory = join(root, galleryPath);
    const native = digestValue(
        execFileSync('bash', ['gallery/fingerprint.sh'], {
            cwd: galleryDirectory,
            encoding: 'utf8',
        })
    );
    if (requireBuiltGallery) {
        const built = digestValue(
            readFileSync(join(galleryDirectory, '.build/gallery.sha256'), 'utf8')
        );
        if (built !== native) {
            throw new Error(
                'Gallery changed since it was built. Rebuild Gallery before collecting paired captures.'
            );
        }
    }

    const hash = createHash('sha256');
    hash.update(`gallery-review-v1\0${native}\0`);
    for (const file of files) {
        hashFile(hash, root, file);
    }
    for (const tree of trees) {
        hashTree(hash, root, tree);
    }
    for (const name of heroPackages) {
        hashTree(hash, root, `apps/website/node_modules/${name}/dist`, distributed);
    }
    return hash.digest('hex');
}

export function galleryArtifactFingerprint(run: string) {
    const hash = createHash('sha256');
    hashFile(hash, run, 'index.html');
    hashFile(hash, run, 'device-menu.png');
    hashTree(hash, run, 'native');
    for (const [id] of pairs) {
        hashFile(hash, run, id + '.png');
    }
    return hash.digest('hex');
}

function digestValue(receipt: string) {
    const digest = receipt.trim().split(/\s+/u)[0];
    if (!(digest && sha256.test(digest))) {
        throw new Error(
            'Gallery source fingerprint is missing or invalid. Rebuild Gallery before collecting paired captures.'
        );
    }
    return digest;
}

function hashTree(hash: Hash, root: string, tree: string, extension?: RegExp) {
    const entries = readdirSync(join(root, tree), { withFileTypes: true }).sort((a, b) =>
        a.name < b.name ? -1 : Number(a.name > b.name)
    );
    for (const entry of entries) {
        const path = `${tree}/${entry.name}`;
        if (entry.isDirectory()) {
            hashTree(hash, root, path, extension);
        } else if (
            entry.isFile() &&
            entry.name !== '.DS_Store' &&
            (!extension || extension.test(entry.name))
        ) {
            hashFile(hash, root, path);
        }
    }
}

function hashFile(hash: Hash, root: string, file: string) {
    const bytes = readFileSync(join(root, file));
    hash.update(`${file}\0${bytes.length}\0`).update(bytes);
}
