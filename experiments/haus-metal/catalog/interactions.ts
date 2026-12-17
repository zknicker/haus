import { z } from 'zod';
import forms from './map-forms.json';
import oss from './map-oss.json';
import pro from './map-pro.json';
import type { Export } from './source';

const mappings = z.array(
    z
        .object({
            components: z.string().min(1),
            page: z.string().min(1).optional(),
            interaction: z.string().min(1),
            remaining: z.string().min(1).optional(),
            captures: z.string().min(1).optional(),
            group: z
                .string()
                .regex(/^[a-z-]+$/u)
                .optional(),
        })
        .strict()
);

export function productComponents(exports: Export[], uses: { id: string; test: boolean }[]) {
    const seen = new Set(uses.filter((use) => !use.test).map((use) => use.id));
    return exports.filter(
        (entry) =>
            (entry.kind === 'component' || entry.kind === 'part') &&
            (seen.has(entry.id) ||
                entry.parts.some((part) => part.aliases.some((id) => seen.has(id))))
    );
}

export function readInteractions(
    inUse: Export[],
    pages: { title: string; pairs: { key: string }[] }[]
) {
    const ids = new Set(inUse.map((entry) => entry.id));
    const registered = new Map(pages.map((page) => [page.title, page]));
    if (registered.size !== pages.length) {
        throw new Error('Gallery story titles must identify exactly one page');
    }
    const interactions = [
        ...readPackageMap('@heroui/react', [...oss, ...forms]),
        ...readPackageMap('@heroui-pro/react', pro),
    ];
    for (const interaction of interactions) {
        for (const id of interaction.components) {
            if (!ids.delete(id)) {
                throw new Error(`Unused, unknown or repeated HeroUI family ${id}`);
            }
        }
        if (interaction.page) {
            const page = registered.get(interaction.page);
            if (!page) {
                throw new Error(`Unknown Gallery page ${interaction.page}`);
            }
            for (const capture of interaction.captures) {
                if (!page.pairs.some((pair) => pair.key === capture)) {
                    throw new Error(`Unknown capture ${capture} on ${interaction.page}`);
                }
            }
        } else if (interaction.captures.length) {
            throw new Error('A capture requires an explicit Gallery page');
        }
    }
    if (ids.size > 0) {
        throw new Error(`Add Gallery interaction scope for: ${Array.from(ids).sort().join(', ')}`);
    }
    return interactions.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
}

const statusOrder = { missing: 0, partial: 1, example: 2 };

function readPackageMap(name: string, raw: unknown) {
    return mappings.parse(raw).map(({ components, captures, ...row }) => {
        const keys = captures?.trim().split(/\s+/u) ?? [];
        if (new Set(keys).size !== keys.length) {
            throw new Error(`Repeated capture on ${components}`);
        }
        const status: keyof typeof statusOrder = row.page
            ? row.remaining
                ? 'partial'
                : 'example'
            : 'missing';
        return {
            ...row,
            components: components
                .trim()
                .split(/\s+/u)
                .map((key) => (key.includes('#') ? `${name}/${key}` : `${name}#${key}`)),
            captures: keys,
            status,
        };
    });
}
