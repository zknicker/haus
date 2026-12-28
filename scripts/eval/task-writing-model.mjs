const codexUrl = 'https://chatgpt.com/backend-api/codex/responses';

export async function completeWithCodex({ context, credential, model, url = codexUrl }) {
    const response = await fetch(url, {
        body: JSON.stringify({
            include: ['reasoning.encrypted_content'],
            input: [developerItem(context.systemPrompt), ...context.messages.flatMap(itemsOf)],
            model,
            parallel_tool_calls: true,
            reasoning: { effort: 'medium', summary: 'auto' },
            store: false,
            stream: true,
            text: { verbosity: 'low' },
            tool_choice: 'auto',
            tools: context.tools.map((tool) => ({ ...tool, strict: null, type: 'function' })),
        }),
        headers: {
            accept: 'text/event-stream',
            authorization: `Bearer ${credential.access}`,
            'chatgpt-account-id': credential.accountId,
            'content-type': 'application/json',
            'openai-beta': 'responses=experimental',
            originator: 'haus',
        },
        method: 'POST',
        signal: AbortSignal.timeout(180000),
    });
    if (!response.ok) {
        throw new Error(`Codex answered ${response.status}.`);
    }
    const events = eventsIn(await response.text());
    if (!events.some(({ type }) => type === 'response.completed')) {
        const failure = events.find(({ type }) => type === 'response.failed');
        throw new Error(failure?.response?.error?.message ?? 'Codex did not finish its response.');
    }
    return events.flatMap(({ item, type }) =>
        type === 'response.output_item.done' ? contentOf(item) : []
    );
}

function developerItem(text) {
    return { content: [{ text, type: 'input_text' }], role: 'developer', type: 'message' };
}

function itemsOf({ content, role, toolCallId }) {
    switch (role) {
        case 'user':
            return [
                { content: [{ text: content, type: 'input_text' }], role: 'user', type: 'message' },
            ];
        case 'assistant':
            return content.map((call) => ({
                arguments: JSON.stringify(call.arguments),
                call_id: call.id,
                name: call.name,
                type: 'function_call',
            }));
        case 'toolResult':
            return [
                {
                    call_id: toolCallId,
                    output: content.map(({ text }) => text).join('\n'),
                    type: 'function_call_output',
                },
            ];
        default:
            throw new Error(`The writing eval has no message role ${role}.`);
    }
}

function eventsIn(stream) {
    return stream
        .split('\n')
        .filter((line) => line.startsWith('data: {'))
        .map((line) => JSON.parse(line.slice('data: '.length)));
}

function contentOf(item) {
    switch (item.type) {
        case 'function_call':
            return [{ arguments: JSON.parse(item.arguments), name: item.name, type: 'toolCall' }];
        case 'message':
            return [{ text: item.content.map(({ text }) => text).join(''), type: 'text' }];
        default:
            return [];
    }
}
