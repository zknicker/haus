import type { SDKMessage } from '@anthropic-ai/claude-agent-sdk';

type ClaudeSdkKey<Message extends SDKMessage = SDKMessage> = Message extends {
    subtype: infer Subtype extends string;
    type: 'system';
}
    ? `system/${Subtype}`
    : Message['type'];

export const claudeSdkCoverage = {
    assistant: 'handled',
    auth_status: 'ignored',
    conversation_reset: 'ignored',
    prompt_suggestion: 'ignored',
    rate_limit_event: 'handled',
    result: 'handled',
    stream_event: 'handled',
    'system/api_retry': 'handled',
    'system/background_tasks_changed': 'handled',
    'system/commands_changed': 'ignored',
    'system/compact_boundary': 'handled',
    'system/control_request_progress': 'ignored',
    'system/elicitation_complete': 'ignored',
    'system/files_persisted': 'ignored',
    'system/hook_progress': 'ignored',
    'system/hook_response': 'ignored',
    'system/hook_started': 'ignored',
    'system/informational': 'ignored',
    'system/init': 'handled',
    'system/local_command_output': 'ignored',
    'system/memory_recall': 'ignored',
    'system/mirror_error': 'ignored',
    'system/model_refusal_fallback': 'ignored',
    'system/model_refusal_no_fallback': 'ignored',
    'system/notification': 'ignored',
    'system/permission_denied': 'ignored',
    'system/plugin_install': 'ignored',
    'system/session_state_changed': 'ignored',
    'system/session_writes_lost': 'ignored',
    'system/status': 'ignored',
    'system/task_notification': 'ignored',
    'system/task_progress': 'ignored',
    'system/task_started': 'ignored',
    'system/task_updated': 'ignored',
    'system/thinking_tokens': 'ignored',
    'system/worker_shutting_down': 'ignored',
    tool_progress: 'ignored',
    tool_use_summary: 'ignored',
    user: 'handled',
} as const satisfies Record<ClaudeSdkKey, 'handled' | 'ignored'>;

type ClaudeHandledKey = {
    [Key in ClaudeSdkKey]: (typeof claudeSdkCoverage)[Key] extends 'handled' ? Key : never;
}[ClaudeSdkKey];

export type ClaudeHandledType = ClaudeHandledKey extends infer Key
    ? Key extends `system/${string}`
        ? 'system'
        : Key
    : never;

export function claudeSdkHandling(type: string, subtype: unknown) {
    const key = type === 'system' && typeof subtype === 'string' ? `system/${subtype}` : type;
    if (!Object.hasOwn(claudeSdkCoverage, key)) {
        return { handling: 'unmodeled' } as const;
    }
    return claudeSdkCoverage[key as ClaudeSdkKey] === 'handled'
        ? ({ handling: 'handled', type: type as ClaudeHandledType } as const)
        : ({ handling: 'ignored' } as const);
}
