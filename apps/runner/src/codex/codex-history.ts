import type { HistoryEntry } from '../turn/carried-history.ts';

export function codexHistoryItems(entries: readonly HistoryEntry[]) {
    return entries.flatMap<object>((entry, index) => {
        switch (entry.kind) {
            case 'input':
                return [message('user', { text: entry.text, type: 'input_text' })];
            case 'answer':
                return [message('assistant', { text: entry.text, type: 'output_text' })];
            default: {
                const call_id = `call_before_${index}`;
                return [
                    {
                        arguments: JSON.stringify(entry.input ?? {}),
                        call_id,
                        name: entry.name,
                        namespace: 'mcp__haus',
                        type: 'function_call',
                    },
                    { call_id, output: entry.output, type: 'function_call_output' },
                ];
            }
        }
    });
}

function message(role: 'assistant' | 'user', content: object) {
    return { content: [content], role, type: 'message' };
}
