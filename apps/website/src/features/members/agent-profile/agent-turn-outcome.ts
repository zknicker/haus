import type { AgentTurnOperationCategory } from '@haus/api';
import { formatAgentActivityEvent } from './agent-activity-model.ts';
import type { AgentActivityTurn } from './agent-activity-turns.ts';

export function formatTurnOutcome(turn: AgentActivityTurn) {
    const actions = [...turn.operations]
        .sort(
            (left, right) =>
                outcomeOrder.indexOf(left.category) - outcomeOrder.indexOf(right.category)
        )
        .map((operation) => {
            const total = operation.completed + operation.failed + operation.interrupted;
            const exceptions = [
                operation.failed > 0 ? `${operation.failed} failed` : null,
                operation.interrupted > 0 ? `${operation.interrupted} interrupted` : null,
            ].filter(Boolean);
            return {
                ...outcomeAction(operation.category, total),
                suffix: exceptions.length > 0 ? ` (${exceptions.join(', ')})` : '',
            };
        });
    if (turn.messageCount > 0) {
        actions.push({ ...outcomeAction('sending_message', turn.messageCount), suffix: '' });
    }
    const parts = [
        ...(turn.kind === 'settled' && turn.status !== 'completed' && turn.failureKind
            ? [(turn.status === 'failed' ? failureReasons : pauseReasons)[turn.failureKind]].filter(
                  (reason) => reason !== undefined
              )
            : []),
        ...actions.map((action, index) => {
            if (action.isRepeat) {
                const count = action.count === 1 ? '' : ` ${action.count} ${action.noun}`;
                return `${action.verb}${count}${action.suffix}`;
            }
            const repeated = index > 0 && actions[index - 1]?.noun === action.noun;
            return `${action.verb} ${action.count}${repeated ? '' : ` ${action.noun}`}${action.suffix}`;
        }),
    ];
    if (isCompacting(turn)) {
        return formatAgentActivityEvent({ category: 'compacting', phase: 'started' });
    }
    if (parts.length > 0) {
        return parts.map((part, index) => (index === 0 ? part : lowerFirst(part))).join(' · ');
    }
    if (turn.kind === 'active') {
        const latest = turn.events.at(-1);
        return latest ? formatAgentActivityEvent(latest) : 'Starting…';
    }
    return turn.status === 'completed' ? 'Stayed quiet' : 'Ended before any action';
}

export function isCompacting(turn: AgentActivityTurn) {
    const latest = turn.events.at(-1);
    return (
        turn.kind === 'active' && latest?.category === 'compacting' && latest.phase === 'started'
    );
}

export const failureReasons: Readonly<Record<string, string>> = {
    authentication: 'Needs sign-in',
    checkout: 'Repo could not be opened',
    configuration: 'Configuration error',
    input: 'Context too long',
    'rate-limit': 'Rate limited',
    restart: 'Cut off by a Haus restart',
    'session-resume': 'Session could not resume',
    timeout: 'Timed out',
    transport: 'Connection lost',
    update: 'Cut off by a Haus update',
};

export const pauseReasons: Readonly<Record<string, string>> = {
    restart: 'Paused by a Haus restart',
    update: 'Paused by a Haus update',
};

const outcomeOrder: readonly AgentTurnOperationCategory[] = [
    'delegating',
    'generating_image',
    'generating_video',
    'editing_files',
    'running_command',
    'searching_web',
    'browsing',
    'reading_files',
    'using_tool',
    'updating_instructions',
    'checking_messages',
];

const outcomeWords: Record<
    AgentTurnOperationCategory | 'sending_message',
    readonly [string, string, string]
> = {
    browsing: ['Took', 'browser action', 'browser actions'],
    checking_messages: ['Checked messages', 'time', 'times'],
    delegating: ['Ran', 'sub-agent', 'sub-agents'],
    editing_files: ['Edited', 'file', 'files'],
    generating_image: ['Generated', 'image', 'images'],
    generating_video: ['Generated', 'video', 'videos'],
    reading_files: ['Read', 'file', 'files'],
    running_command: ['Ran', 'command', 'commands'],
    searching_web: ['Searched the web', 'time', 'times'],
    sending_message: ['Sent', 'message', 'messages'],
    updating_instructions: ['Updated instructions', 'time', 'times'],
    using_tool: ['Used', 'tool', 'tools'],
};

function outcomeAction(category: keyof typeof outcomeWords, count: number) {
    const [verb, one, many] = outcomeWords[category];
    return { count, isRepeat: one === 'time', noun: count === 1 ? one : many, verb };
}

function lowerFirst(value: string) {
    return value.charAt(0).toLowerCase() + value.slice(1);
}
