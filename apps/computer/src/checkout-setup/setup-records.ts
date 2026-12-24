import { readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { repoNameSchema } from '@haus/api';
import * as z from 'zod';
import { hasCode, readJsonFile, writeDurableJson } from '../durable-json.ts';
import { type TrackedProcess, trackedProcessSchema } from '../process-tree.ts';

const ownerSchema = z.object({
    agentId: z.string().min(1),
    id: z.string().min(1),
    repository: repoNameSchema,
    startedAt: z.iso.datetime({ offset: true }),
});
export type SetupOwner = z.infer<typeof ownerSchema>;

const recordSchema = ownerSchema.extend({ tree: z.array(trackedProcessSchema) });
export type SetupRecord = z.infer<typeof recordSchema>;

export function createSetupRecords(serverRoot: string) {
    const folder = join(serverRoot, 'checkout-setups');
    return {
        open(owner: SetupOwner) {
            const file = join(folder, `${owner.id}.json`);
            let saved: string | null = null;
            let closed = false;
            let last = Promise.resolve();
            const next = (work: () => Promise<void>) => {
                last = last.then(work).catch((cause: unknown) => {
                    console.error(
                        `The record of setup ${owner.id} was not kept: ${cause instanceof Error ? cause.message : cause}`
                    );
                });
                return last;
            };
            return {
                close: () => {
                    closed = true;
                    return next(() => rm(file, { force: true }));
                },
                save: (tree: readonly TrackedProcess[]) =>
                    next(async () => {
                        const text = JSON.stringify(tree);
                        if (!closed && text !== saved) {
                            await writeDurableJson(file, { ...owner, tree } satisfies {
                                tree: readonly TrackedProcess[];
                            });
                            saved = text;
                        }
                    }),
            };
        },
        async left() {
            const files = await readdir(folder).catch((cause: unknown) => {
                if (hasCode(cause, 'ENOENT')) {
                    return [];
                }
                throw cause;
            });
            const left: SetupRecord[] = [];
            for (const file of files.filter((name) => name.endsWith('.json'))) {
                const path = join(folder, file);
                const parsed = recordSchema.safeParse(await readJsonFile(path).catch(() => null));
                if (parsed.success) {
                    left.push(parsed.data);
                } else {
                    console.error(`Skipped the unreadable setup record ${path}.`);
                }
            }
            return left;
        },
        forget: (id: string) => rm(join(folder, `${id}.json`), { force: true }),
    };
}
export type SetupRecords = ReturnType<typeof createSetupRecords>;
