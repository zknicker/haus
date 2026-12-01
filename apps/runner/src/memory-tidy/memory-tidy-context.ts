import { memoryFileName } from '@haus/agent-prompt';
import { artifactListPageMax, type MemoryTidyAttention } from '@haus/api';
import * as z from 'zod';
import type { RunAuthority } from '../run-context.ts';
import { agentGet, readAgentProfile, readDriveText } from '../turn/agent-drive.ts';

const listSchema = z.object({ artifacts: z.array(z.object({ path: z.string().min(1) })) });

export async function readMemoryTidyContext(authority: RunAuthority) {
    const { handle, session } = await readAgentProfile(authority);
    const area = `agents/${handle}`;
    const [memory, listed] = await Promise.all([
        session.memoryPath === null ? null : readDriveText(authority, session.memoryPath),
        agentGet(
            authority,
            `/api/agent/artifacts?${new URLSearchParams({
                limit: String(artifactListPageMax),
                order: 'path',
                prefix: `${area}/notes`,
                recursive: 'true',
            })}`,
            `${area}/notes`,
            { missing: true }
        ),
    ]);
    const notes = (listed === null ? [] : listSchema.parse(listed).artifacts).map((artifact) =>
        artifact.path.slice(area.length + 1)
    );
    return { handle, memory, notes };
}

export function composeMemoryTidyInput(
    context: Awaited<ReturnType<typeof readMemoryTidyContext>>,
    attention: MemoryTidyAttention
) {
    const memory = context.memory?.trimEnd() ?? '';
    return [
        '<haus-memory-tidy>',
        attention.cause === 'compaction'
            ? 'Your session just compacted, so this is a good moment to tidy your memory.'
            : `Your ${memoryFileName} just grew past the warning size.`,
        `Work in drive/agents/${context.handle}/, with paths under it; this pass's tools reach nothing else.`,
        '',
        memory.length > 0
            ? `Your ${memoryFileName}, ${memory.length.toLocaleString('en-US')} characters:\n\n${memory}`
            : `You have no ${memoryFileName} yet.`,
        '',
        context.notes.length > 0
            ? `Your notes/ (${context.notes.length}):\n${context.notes.map((path) => `- ${path}`).join('\n')}`
            : 'Your notes/ is empty.',
        '</haus-memory-tidy>',
    ].join('\n');
}
