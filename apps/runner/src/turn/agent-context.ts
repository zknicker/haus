import type { RuleFile, SkillListingEntry } from '@haus/agent-prompt';
import type { RunAuthority } from '../run-context.ts';
import { readAgentProfile, readDriveText, readSkillListing } from './agent-drive.ts';
import { readManagedSkillNotice } from './managed-skill-notice.ts';

interface ContextReader {
    readonly authority: RunAuthority;
    readonly lastReads: LastDriveReads;
    readonly log: (line: string) => void;
}

export class LastDriveReads {
    readonly skills = new Map<string, SkillListingEntry[]>();
    readonly texts = new Map<string, string | null>();
}

export async function readAgentContext(input: ContextReader) {
    const { handle, session } = await readAgentProfile(input.authority);
    const { skills: listings, texts } = input.lastReads;
    const readText = (path: string) =>
        readOrLast(input, texts, path, () => readDriveText(input.authority, path));
    const [memory, rules, skills, skillNotice] = await Promise.all([
        session.memoryPath === null ? null : readText(session.memoryPath),
        Promise.all(
            session.rulePaths.map(async (path) => {
                const content = await readText(path);
                const file: RuleFile | null = content === undefined ? null : { content, path };
                return file;
            })
        ),
        readOrLast(input, listings, `agents/${handle}/skills`, () =>
            readSkillListing(input.authority, handle)
        ),
        readManagedSkillNotice(input.authority).catch((error: unknown) => {
            input.log(`Runner could not read ${handle}'s skill update notice: ${String(error)}`);
            return null;
        }),
    ]);
    const read = rules.filter((file) => file !== null);
    return {
        hasEveryRule: read.length === rules.length,
        memory: memory ?? null,
        policy: session,
        rules: read,
        skillNotice,
        skills: skills ?? [],
    };
}

async function readOrLast<T>(
    input: ContextReader,
    last: Map<string, T>,
    path: string,
    read: () => Promise<T>
) {
    const key = `${input.authority.agentId} ${path}`;
    try {
        last.set(key, await read());
    } catch (error) {
        const using = last.has(key) ? 'so this turn uses the last one it read' : 'and has none yet';
        input.log(`Runner could not read ${path}, ${using}: ${String(error)}`);
    }
    return last.get(key);
}
