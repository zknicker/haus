import { isFatalTurnEvent, type TurnEvent } from './turn-event.ts';

interface GrammarState {
    readonly openReasoning: Set<string>;
    readonly openTools: Set<string>;
    terminal: TurnEvent['type'] | null;
    readonly violations: string[];
}

export function turnEventGrammar(events: readonly TurnEvent[], shape: 'stream' | 'turn' = 'turn') {
    const state: GrammarState = {
        openReasoning: new Set(),
        openTools: new Set(),
        terminal: null,
        violations: [],
    };
    for (const event of events) {
        if (state.terminal) {
            state.violations.push(`${event.type} after ${state.terminal}`);
        } else {
            step(state, event);
        }
    }
    if (shape === 'turn' && state.terminal === null) {
        state.violations.push('no terminal event');
    }
    return state.violations;
}

function step(state: GrammarState, event: TurnEvent) {
    switch (event.type) {
        case 'tool-call':
        case 'tool-result':
        case 'tool-error':
            toolStep(state, event.type, event.toolCallId);
            break;
        case 'reasoning-start':
        case 'reasoning-delta':
        case 'reasoning-end':
            reasoningStep(state, event.type, event.id);
            break;
        case 'turn-finish':
            state.violations.push(
                ...[...state.openTools].map((id) => `turn-finish with tool-call ${id} open`),
                ...[...state.openReasoning].map((id) => `turn-finish with reasoning ${id} open`)
            );
            state.terminal = event.type;
            break;
        case 'abort':
            state.terminal = event.type;
            break;
        case 'error':
        case 'progress':
        case 'session-failure':
        case 'step-finish':
        case 'text-delta':
            state.terminal = isFatalTurnEvent(event) ? event.type : null;
            break;
        default: {
            const unhandled: never = event;
            throw new Error(`Unhandled turn event ${JSON.stringify(unhandled)}.`);
        }
    }
}

function toolStep(state: GrammarState, type: TurnEvent['type'], id: string) {
    if (type === 'tool-call') {
        if (state.openTools.has(id)) {
            state.violations.push(`tool-call ${id} repeated while open`);
        }
        state.openTools.add(id);
    } else if (!state.openTools.delete(id)) {
        state.violations.push(`${type} ${id} without an open tool-call`);
    }
}

function reasoningStep(state: GrammarState, type: TurnEvent['type'], id: string) {
    const open = state.openReasoning.has(id);
    if (type === 'reasoning-start') {
        if (open) {
            state.violations.push(`reasoning-start ${id} repeated while open`);
        }
        state.openReasoning.add(id);
    } else if (!open) {
        state.violations.push(
            type === 'reasoning-end'
                ? `reasoning-end ${id} without reasoning-start`
                : `reasoning-delta ${id} outside reasoning`
        );
    } else if (type === 'reasoning-end') {
        state.openReasoning.delete(id);
    }
}
