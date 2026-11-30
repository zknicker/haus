import { join } from 'node:path';
import type { RepoCheckoutSource } from '@haus/api';
import { repoParts } from './layout.ts';

export type CheckoutPlan =
    | { kind: 'folder'; path: string }
    | { kind: 'clone'; target: string }
    | { kind: 'refused'; text: string };

export function planCheckout(input: {
    defaultReposFolder: string;
    repository: string;
    source: RepoCheckoutSource | undefined;
}) {
    const { source } = input;
    if (source === undefined) {
        return {
            kind: 'refused',
            text: `Haus Server sent no folder or clone for ${input.repository}. Update Haus Server and Haus Computer, then check out again.`,
        } satisfies CheckoutPlan;
    }
    if (source.kind === 'folder') {
        return { kind: 'folder', path: source.path } satisfies CheckoutPlan;
    }
    const { name, owner } = repoParts(input.repository);
    return {
        kind: 'clone',
        target: join(source.reposFolder ?? input.defaultReposFolder, owner, name),
    } satisfies CheckoutPlan;
}
