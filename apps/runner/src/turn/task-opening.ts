import { composeTaskCheckout, composeTaskReplay, taskCheckoutCommand } from '@haus/agent-prompt';
import { type AgentStartCommand, type RunnerSessionPolicy, taskReplaySchema } from '@haus/api';
import type { RunAuthority, RunTools } from '../run-context.ts';
import { agentGet, readDriveText } from './agent-drive.ts';
import { StartingCheckoutError } from './turn-failure.ts';

const maxPreloadedDriveFiles = 5;
const maxPreloadedFileChars = 8_000;
const maxPreloadedTotalChars = 24_000;
const driveUriPattern = /drive:\/\/([^\s)\]`"'>]+)/gu;

export interface TaskOpeningInput {
    readonly authority: RunAuthority;
    readonly log: (line: string) => void;
    readonly policy: RunnerSessionPolicy | null;
    readonly signal: AbortSignal;
    readonly start: AgentStartCommand;
    readonly tools: RunTools;
}

export async function composeTaskOpening(input: TaskOpeningInput) {
    const task = input.policy?.kind === 'task' ? input.policy.task : null;
    if (!task) {
        return null;
    }
    const [checkout, replay, attachedDrive] = await Promise.all([
        task.repo ? checkOut(input, task.repo) : null,
        readReplay(input),
        readAttachedDriveFiles(input),
    ]);
    const opening = [checkout, replay, attachedDrive].filter((part) => part !== null).join('\n\n');
    return opening || null;
}

export function extractBriefDrivePaths(inbox: AgentStartCommand['inbox']) {
    const paths: string[] = [];
    const seen = new Set<string>();
    for (const item of inbox) {
        if (!item.content) {
            continue;
        }
        for (const match of item.content.matchAll(driveUriPattern)) {
            const raw = (match[1] ?? '').replace(/[.,;:!?]+$/u, '').replace(/^\/+/u, '');
            if (
                !raw ||
                seen.has(raw) ||
                raw.split('/').some((segment) => segment === '' || segment === '..')
            ) {
                continue;
            }
            seen.add(raw);
            paths.push(raw);
            if (paths.length >= maxPreloadedDriveFiles) {
                return paths;
            }
        }
    }
    return paths;
}

async function readAttachedDriveFiles(input: TaskOpeningInput) {
    const paths = extractBriefDrivePaths(input.start.inbox);
    if (paths.length === 0) {
        return null;
    }
    const sections: string[] = [];
    let totalChars = 0;
    for (const path of paths) {
        let content: string | null = null;
        try {
            content = await readDriveText(input.authority, path);
        } catch (error) {
            input.log(`Runner could not preload Drive file ${path}: ${String(error)}`);
            continue;
        }
        if (content === null) {
            continue;
        }
        const trimmed = content.trimEnd();
        const remaining = maxPreloadedTotalChars - totalChars;
        if (remaining <= 0) {
            break;
        }
        const limit = Math.min(maxPreloadedFileChars, remaining);
        const body =
            trimmed.length > limit
                ? `${trimmed.slice(0, limit)}\n\n[Truncated at ${limit} characters; use \`haus drive view ${path}\` for the full file.]`
                : trimmed;
        totalChars += body.length;
        sections.push(`### ${path}\n\n${body}`);
    }
    if (sections.length === 0) {
        return null;
    }
    return `## Attached Drive files\n\n${sections.join('\n\n')}`;
}

async function checkOut(input: TaskOpeningInput, repo: { name: string; ref: string | null }) {
    const outcome = await input.tools.bash(
        'task-checkout',
        { command: taskCheckoutCommand({ ref: repo.ref, repo: repo.name }) },
        input.signal
    );
    const output = outcome.content
        .flatMap((part) => (part.type === 'text' ? [part.text] : []))
        .join('\n');
    if (outcome.isError) {
        throw new StartingCheckoutError(repo.name, output);
    }
    return composeTaskCheckout({
        output,
        ref: repo.ref,
        repo: repo.name,
    });
}

async function readReplay(input: TaskOpeningInput) {
    const sequences = input.start.inbox.map((item) => item.sequence).filter((seq) => seq > 0);
    const query = sequences.length > 0 ? `?before=${Math.min(...sequences)}` : '';
    try {
        const replay = taskReplaySchema.parse(
            await agentGet(input.authority, `/api/agent/tasks/replay${query}`, 'the Task chat')
        );
        return composeTaskReplay(replay);
    } catch (error) {
        input.log(`Runner could not reread ${input.start.agentId}'s Task chat: ${String(error)}`);
        return null;
    }
}
