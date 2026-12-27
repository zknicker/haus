import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { digest } from '../turn/pooled-harness.ts';
import { contextPart } from './codex-context.ts';
import type { CodexToolSpecs } from './codex-tools.ts';

const seenSchema = z.object({ threadId: z.string(), tools: z.record(z.string(), z.string()) });

export async function codexToolNews(agentDir: string, threadId: string, specs: CodexToolSpecs) {
    const path = join(agentDir, 'codex', 'haus-tools-seen.json');
    const tools = Object.fromEntries(
        specs.map((spec) => [spec.name, digest(JSON.stringify(spec))])
    );
    const last = await lastSeen(path);
    const text = last?.threadId === threadId ? newsBetween(last.tools, tools) : null;
    const seen = JSON.stringify({ threadId, tools });
    let news = text
        ? Object.fromEntries([contextPart(`haus-tools-${digest(seen).slice(0, 8)}`, text)])
        : {};
    let told = last?.threadId === threadId && text === null;
    return {
        get context() {
            return news;
        },
        async told() {
            if (!told) {
                told = true;
                news = {};
                await writeFile(path, seen);
            }
        },
    };
}

export type CodexToolNews = Awaited<ReturnType<typeof codexToolNews>>;

async function lastSeen(path: string) {
    try {
        return seenSchema.parse(JSON.parse(await readFile(path, 'utf8')));
    } catch {
        return null;
    }
}

function newsBetween(before: Record<string, string>, now: Record<string, string>) {
    const names = Object.keys(now);
    const news = [
        ['Changed', names.filter((name) => before[name] && before[name] !== now[name])],
        ['New', names.filter((name) => !before[name])],
        ['Gone', Object.keys(before).filter((name) => !now[name])],
    ] as const;
    const lists = news.flatMap(([title, tools]) =>
        tools.length > 0 ? `${title}: ${tools.join(', ')}.` : []
    );
    return lists.length > 0
        ? `Haus updated your tools since your last turn. ${lists.join(' ')} Your earlier calls followed the old descriptions; the ones you have now are current.`
        : null;
}
