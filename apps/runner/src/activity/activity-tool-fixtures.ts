import { isHausCliCommand } from '@haus/api/haus-cli-command';
import type { ComputerAgentActivityCategory } from './agent-activity.ts';

export interface ComputerToolActivity {
    category: ComputerAgentActivityCategory;
    outcome: 'activity';
    toolRef?: string;
}

export type ComputerToolClassification = ComputerToolActivity | { outcome: 'skip' };

export const computerNativeToolActivityFixtures = {
    'claude-code': {
        Agent: 'delegating',
        Bash: 'running_command',
        Edit: 'editing_files',
        Glob: 'reading_files',
        Grep: 'reading_files',
        Read: 'reading_files',
        Task: 'delegating',
        Write: 'editing_files',
        WebFetch: 'browsing',
        WebSearch: 'searching_web',
        bash: 'running_command',
        edit: 'editing_files',
        glob: 'reading_files',
        grep: 'reading_files',
        read: 'reading_files',
        webSearch: 'searching_web',
        write: 'editing_files',
    },
    codex: {
        apply_patch: 'editing_files',
        bash: 'running_command',
        image_gen: 'using_tool',
        webSearch: 'searching_web',
    },
    'grok-build': {
        bash: 'running_command',
        edit: 'editing_files',
        grep: 'reading_files',
        image_edit: 'using_tool',
        image_gen: 'using_tool',
        image_to_video: 'using_tool',
        list_dir: 'reading_files',
        read_file: 'reading_files',
        reference_to_video: 'using_tool',
        web_fetch: 'browsing',
        webSearch: 'searching_web',
        write: 'editing_files',
    },
} as const satisfies Record<string, Readonly<Record<string, ComputerAgentActivityCategory>>>;

export const computerSyntheticHarnessToolFixtures = {
    compaction: 'skip',
    fileChange: 'editing_files',
} as const satisfies Readonly<Record<string, ComputerAgentActivityCategory | 'skip'>>;

export function syntheticHarnessToolActivity(
    toolName: string,
    providerExecuted: boolean
): ComputerAgentActivityCategory | 'skip' | undefined {
    if (!providerExecuted) {
        return undefined;
    }
    return computerSyntheticHarnessToolFixtures[
        toolName as keyof typeof computerSyntheticHarnessToolFixtures
    ];
}

export function knownToolCategory(
    runtimeId: string,
    toolName: string,
    nativeName?: string
): ComputerAgentActivityCategory | undefined {
    const mapping: Readonly<Record<string, ComputerAgentActivityCategory>> | undefined =
        computerNativeToolActivityFixtures[
            runtimeId as keyof typeof computerNativeToolActivityFixtures
        ];
    return mapping?.[nativeName ?? toolName] ?? mapping?.[toolName];
}

export function classifyShellCall(
    category: ComputerAgentActivityCategory,
    input: unknown
): ComputerToolClassification {
    return category === 'running_command' && isHausCliCommand(input)
        ? { outcome: 'skip' }
        : { category, outcome: 'activity' };
}

export function isMcpName(value: string | undefined): boolean {
    return value?.startsWith('mcp__') ?? false;
}
