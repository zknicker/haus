import fs from 'node:fs/promises';
import path from 'node:path';

export interface SeedAgentWorkspaceInput extends StarterMemoryInput {
    workspaceDir: string;
}

export interface StarterMemoryInput {
    agentName: string;
    bio?: string | null;
    /** The standing instruction the Agent that made this one wrote for it. */
    brief?: string | null;
    /** Whose brief it is, so the new Agent knows who to go back to. */
    briefAuthorHandle?: string | null;
}

/**
 * Seed a fresh agent workspace. No-op (returns false) when the workspace
 * already has a MEMORY.md — an owned workspace is never overwritten.
 */
export async function seedAgentWorkspace(input: SeedAgentWorkspaceInput): Promise<boolean> {
    const memoryPath = path.join(input.workspaceDir, 'MEMORY.md');
    if (await pathExists(memoryPath)) {
        return false;
    }

    await fs.mkdir(path.join(input.workspaceDir, 'notes'), { recursive: true });
    await fs.writeFile(memoryPath, renderStarterMemory(input));
    return true;
}

export function renderStarterMemory(input: StarterMemoryInput): string {
    const role = input.bio?.trim() || 'No role defined yet.';

    return `# ${input.agentName}

## Role

${role}
${renderBriefSection(input)}
## Standing Preferences

- None recorded yet.

## Active Context

- First startup.

## Key Knowledge

- No notes yet.
`;
}

function renderBriefSection(input: StarterMemoryInput): string {
    const brief = input.brief?.trim();
    const author = input.briefAuthorHandle?.trim();
    if (!(brief && author)) {
        return '';
    }
    return `\n## Standing brief from @${author}\n\n${brief}\n`;
}

async function pathExists(filePath: string): Promise<boolean> {
    return await fs
        .stat(filePath)
        .then(() => true)
        .catch(() => false);
}
