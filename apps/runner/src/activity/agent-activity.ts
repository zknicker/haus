export type ComputerAgentActivityCategory =
    | 'browsing'
    | 'checking_messages'
    | 'compacting'
    | 'delegating'
    | 'editing_files'
    | 'reading_files'
    | 'running_command'
    | 'searching_web'
    | 'sending_message'
    | 'starting_work'
    | 'thinking'
    | 'updating_instructions'
    | 'using_tool'
    | 'working';

export type ComputerAgentActivityPhase = 'completed' | 'failed' | 'interrupted' | 'started';

export interface ComputerAgentActivityUpdate {
    category: ComputerAgentActivityCategory;
    occurredAt: string;
    operationId?: string;
    phase: ComputerAgentActivityPhase;
    toolRef?: string;
}
