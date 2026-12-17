import { readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, relative } from 'node:path';
import { z } from 'zod';
import {
    galleryArtifactFingerprint,
    galleryReviewFingerprint,
} from '../../../apps/website/e2e/nova/gallery-fingerprint';

const capture = z.object({
    id: z.string().regex(/^[a-z][a-z0-9-]*$/u),
    page: z.string().min(1),
});

const result = z.object({
    journey: z.literal('gallery.review'),
    status: z.literal('captured'),
    runId: z.string().regex(/^\d{13}-[a-f0-9]{6}$/u),
    foreground: z.literal(false),
    sourceFingerprint: z
        .string({
            error: 'This Gallery review has no source fingerprint. Run a fresh paired review.',
        })
        .regex(/^[a-f0-9]{64}$/u),
    artifactFingerprint: z.string().regex(/^[a-f0-9]{64}$/u),
    captures: z.array(capture).min(1),
});

export function readProof(
    root: string,
    output: string,
    input: string,
    pairs: { key: string; page: string }[]
) {
    const path = realpathSync(input);
    const run = dirname(path);
    const parity = realpathSync(join(root, 'apps/nova/.build/parity'));
    const proof = result.parse(JSON.parse(readFileSync(path, 'utf8')));
    if (
        basename(path) !== 'result.json' ||
        dirname(run) !== parity ||
        basename(run) !== proof.runId
    ) {
        throw new Error('Use result.json from one isolated Gallery review run in this checkout');
    }
    if (proof.sourceFingerprint !== galleryReviewFingerprint(root)) {
        throw new Error(
            'Gallery review sources changed since this capture. Run a fresh paired review.'
        );
    }
    if (galleryArtifactFingerprint(run) !== proof.artifactFingerprint) {
        throw new Error(
            'Gallery review artifacts changed after capture. Run a fresh paired review.'
        );
    }
    const index = join(run, 'index.html');
    const html = readFileSync(index, 'utf8');
    const expected = new Map(pairs.map((pair) => [pair.key, pair.page]));
    const observed = new Set<string>();
    const base = relative(output, index).split('/').map(encodeURIComponent).join('/');
    const captures = proof.captures.map(({ id, page }) => {
        if (
            observed.has(id) ||
            expected.get(id) !== page ||
            !html.includes(`<article id="${id}">`)
        ) {
            throw new Error(
                `Gallery capture ${id}:${page} differs from the current paired scenario`
            );
        }
        observed.add(id);
        return { id, page, href: `${base}#${id}` };
    });
    if (observed.size !== expected.size) {
        throw new Error(
            'The Gallery review is missing current paired scenarios. Use a fresh full run.'
        );
    }
    return {
        runId: proof.runId,
        sourceFingerprint: proof.sourceFingerprint,
        capturedAt: new Date(Number(proof.runId.slice(0, 13))).toISOString(),
        report: base,
        result: relative(output, path).split('/').map(encodeURIComponent).join('/'),
        captures,
    };
}
