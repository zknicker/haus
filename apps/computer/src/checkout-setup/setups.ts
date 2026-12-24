import { existsSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';
import { readJsonFile, writeDurableJson } from '../durable-json.ts';
import { linkedAdminDir, readSessionGeneration } from '../repos/worktree-marker.ts';
import { serialized } from '../serialized.ts';
import type { DeclaredSetup } from './declared-setup.ts';
import {
    type SetupHost,
    type SetupProcess,
    type SetupTarget,
    startSetupProcess,
} from './setup-process.ts';

const timestamp = z.iso.datetime({ offset: true });
const endSchema = z.discriminatedUnion('state', [
    z.object({ endedAt: timestamp, state: z.literal('done') }),
    z.object({
        endedAt: timestamp,
        exitCode: z.number().int().nullable(),
        state: z.literal('failed'),
        tail: z.string(),
    }),
]);
export type SetupEnd = z.infer<typeof endSchema>;

const keptSchema = z.union([
    endSchema,
    z.object({ startedAt: timestamp, state: z.literal('running') }),
]);
type KeptSetup = z.infer<typeof keptSchema>;

export interface LiveSetup {
    end: (reason: string) => Promise<unknown>;
    finished: Promise<SetupEnd>;
    startedAt: string;
    target: SetupTarget;
}

const setupFile = 'haus-setup.json';
const tailLines = 40;
const tailChars = 6000;

export function createSetups(host: SetupHost & { setupTimeoutMs: number }) {
    const live = new Map<string, LiveSetup>();
    const unkept = new Map<string, SetupEnd>();

    function start(target: SetupTarget, setup: DeclaredSetup) {
        return serialized(`checkout-setup:${target.path}`, async () => {
            const current = live.get(target.path);
            if (current) {
                return current;
            }
            const process = await startSetupProcess(host, target, setup.command);
            unkept.delete(target.path);
            await keep(target.path, { startedAt: process.startedAt, state: 'running' });
            const started = watchSetup(target, process);
            live.set(target.path, started);
            return started;
        });
    }

    function watchSetup(target: SetupTarget, process: SetupProcess) {
        let endedBy: string | null = null;
        const end = (reason: string) => {
            endedBy ??= reason;
            return process.end();
        };
        const timer = setTimeout(() => {
            const minutes = Math.max(1, Math.round(host.setupTimeoutMs / 60_000));
            end(`Haus stopped setup after ${minutes} minute${minutes === 1 ? '' : 's'}.`).catch(
                (cause: unknown) => {
                    console.error(
                        `Setup in ${target.path} did not stop at its time limit: ${cause instanceof Error ? cause.message : cause}`
                    );
                }
            );
        }, host.setupTimeoutMs);
        const finished = process.exited.then(async (exitCode) => {
            clearTimeout(timer);
            const endedAt = new Date().toISOString();
            const tail = process.output.tail(tailLines, tailChars);
            const outcome: SetupEnd =
                exitCode === 0 && endedBy === null
                    ? { endedAt, state: 'done' }
                    : {
                          endedAt,
                          exitCode: endedBy === null ? exitCode : null,
                          state: 'failed',
                          tail: [tail, endedBy].filter(Boolean).join('\n'),
                      };
            if (!(await keep(target.path, outcome))) {
                unkept.set(target.path, outcome);
            }
            live.delete(target.path);
            return outcome;
        });
        return { end, finished, startedAt: process.startedAt, target } satisfies LiveSetup;
    }

    return {
        endAgent: async (agentId: string, through?: number) => {
            for (const setup of [...live.values()].filter(
                ({ target }) => target.agentId === agentId
            )) {
                const generation = (await readSessionGeneration(setup.target.path)) ?? 0;
                if (through === undefined || generation <= through) {
                    await setup.end('Haus stopped setup when it stopped this Task.');
                    await setup.finished;
                }
            }
        },
        endAll: () =>
            Promise.all(
                [...live.values()].map(async (setup) => {
                    await setup.end('Haus Computer stopped before setup finished.');
                    await setup.finished;
                })
            ),
        earlier: async (path: string) => {
            const kept = unkept.get(path) ?? (await readKept(path));
            return kept?.state === 'running'
                ? ({
                      endedAt: kept.startedAt,
                      exitCode: null,
                      state: 'failed',
                      tail: 'Haus Computer restarted before setup finished.',
                  } satisfies SetupEnd)
                : kept;
        },
        live: (path: string) => live.get(path) ?? null,
        start,
    };
}
export type Setups = ReturnType<typeof createSetups>;

async function keep(path: string, setup: KeptSetup) {
    try {
        const admin = await linkedAdminDir(path);
        if (admin !== null && existsSync(admin)) {
            await writeDurableJson(join(admin, setupFile), setup);
        }
        return true;
    } catch (cause) {
        console.error(
            `The setup record of ${path} was not kept: ${cause instanceof Error ? cause.message : cause}`
        );
        return false;
    }
}

async function readKept(path: string) {
    const admin = await linkedAdminDir(path);
    if (admin === null) {
        return null;
    }
    const parsed = keptSchema.safeParse(
        await readJsonFile(join(admin, setupFile)).catch(() => null)
    );
    return parsed.success ? parsed.data : null;
}
