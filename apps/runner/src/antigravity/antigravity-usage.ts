import { homedir } from 'node:os';
import type { ModelConnectionCapacityWindow } from '@haus/api';
import * as z from 'zod';
import { antigravityBinary } from './antigravity-binary.ts';
import {
    antigravityLoginEnvironment,
    antigravityLoginFolder,
    deleteLoginMadeAgain,
} from './antigravity-login-folder.ts';
import { antigravityThisMac, usesThisMac } from './antigravity-login-this-mac.ts';

const readTimeoutMs = 60 * 1000;
const geminiPrefix = 'gemini-';

const usageSchema = z.object({
    command: z.object({
        data: z.object({
            groups: z.array(
                z.object({
                    buckets: z.array(
                        z.object({
                            id: z.string(),
                            remaining_fraction: z.number().min(0).max(1),
                            reset_time: z.iso.datetime().optional(),
                            window: z.string(),
                        })
                    ),
                })
            ),
        }),
    }),
});

export class AntigravitySignedOutError extends Error {
    constructor() {
        super('Google signed this plan out.');
        this.name = 'AntigravitySignedOutError';
    }
}

export async function readAntigravityUsage(input: {
    command?: readonly string[];
    dataDir: string;
    loginId: string;
}) {
    const { home } = antigravityLoginFolder(input.dataDir, input.loginId);
    const child = Bun.spawn(
        [...(input.command ?? [antigravityBinary()]), 'usage', '--output-format', 'json'],
        {
            env: usesThisMac(input.loginId)
                ? { ...antigravityThisMac(), PATH: '/usr/bin:/bin', USER: process.env.USER ?? '' }
                : antigravityLoginEnvironment(home),
            cwd: usesThisMac(input.loginId) ? homedir() : home,
            killSignal: 'SIGKILL',
            stderr: 'pipe',
            stdin: 'ignore',
            stdout: 'pipe',
            timeout: readTimeoutMs,
        }
    );
    const [stdout, stderr, exitCode] = await Promise.all([
        new Response(child.stdout).text(),
        new Response(child.stderr).text(),
        child.exited,
    ]);
    await deleteLoginMadeAgain(input.dataDir, input.loginId);
    if (exitCode !== 0) {
        throw /please sign in/iu.test(`${stdout}${stderr}`)
            ? new AntigravitySignedOutError()
            : new Error(`Google's CLI could not read the plan (exit ${exitCode}).`);
    }
    return geminiWindows(stdout);
}

function geminiWindows(text: string) {
    const { groups } = usageSchema.parse(JSON.parse(text)).command.data;
    const buckets = groups
        .flatMap((group) => group.buckets)
        .filter(({ id }) => id.startsWith(geminiPrefix));
    const windows: ModelConnectionCapacityWindow[] = windowNames.flatMap(({ id, label, window }) =>
        buckets
            .filter((bucket) => bucket.window === window)
            .map((bucket) => ({
                id,
                label,
                resetsAt: bucket.reset_time ? new Date(bucket.reset_time).toISOString() : null,
                usedPercent: Math.round((1 - bucket.remaining_fraction) * 100),
            }))
    );
    return windows;
}

const windowNames = [
    { id: 'current-session', label: '5-hour', window: '5h' },
    { id: 'current-week', label: 'Weekly', window: 'weekly' },
] as const;
