import { afterEach, describe, expect, test } from 'bun:test';
import { webSearchNotConfigured } from '@haus/agent-prompt';
import { drainCleanups } from '../runner-test-server.ts';
import { responsesAnswer, responsesStream, searchTurn, toolsOf } from './provider-stand-in.ts';

afterEach(drainCleanups);

const functionCall = {
    arguments: '{"query":"haus release day"}',
    call_id: 'call_1',
    id: 'fc_1',
    name: 'web_search',
    status: 'completed',
    type: 'function_call',
};

const searchCall = () =>
    responsesStream([
        { response: { id: 'resp_1', status: 'in_progress' }, type: 'response.created' },
        {
            item: { ...functionCall, arguments: '', status: 'in_progress' },
            output_index: 0,
            type: 'response.output_item.added',
        },
        { item: functionCall, output_index: 0, type: 'response.output_item.done' },
        {
            response: {
                id: 'resp_1',
                output: [functionCall],
                status: 'completed',
                usage: { input_tokens: 10, output_tokens: 5, total_tokens: 15 },
            },
            type: 'response.completed',
        },
    ]);

const hostedSearch = () =>
    responsesAnswer({
        citations: [{ title: 'Haus releases', url: 'https://haus.example/releases' }],
        searches: [{ id: 'ws_1', query: 'haus release day' }],
        text: 'Haus ships on Tuesdays.',
    });

const hostedEvents = [
    {
        input: { query: 'haus release day' },
        nativeName: 'web_search',
        providerExecuted: true,
        toolCallId: 'ws_1',
        toolName: 'webSearch',
        type: 'tool-call',
    },
    {
        nativeName: 'web_search',
        output: {
            query: 'haus release day',
            sources: [{ title: 'Haus releases', url: 'https://haus.example/releases' }],
        },
        providerExecuted: true,
        toolCallId: 'ws_1',
        toolName: 'webSearch',
        type: 'tool-result',
    },
    'step-finish',
    { type: 'turn-finish', usage: true },
];

describe('native web search on Pi', () => {
    test('the xAI request carries the hosted web_search tool and its citations reach the turn', async () => {
        const { events, requests } = await searchTurn({
            answers: [hostedSearch],
            modelId: 'grok-4.7',
            webSearch: true,
        });

        expect(requests.map((request) => request.path)).toEqual(['/xai/v1/responses']);
        expect(toolsOf(requests[0]?.body ?? {})).toEqual([...baseTools, 'web_search']);
        expect(events.steps).toEqual(hostedEvents);
    });

    test('an opened page is a source, and a page cited twice with tracking parameters is one source', async () => {
        const { events } = await searchTurn({
            answers: [
                () =>
                    responsesAnswer({
                        citations: [
                            {
                                title: 'Haus releases',
                                url: 'https://haus.example/releases?utm_source=openai',
                            },
                            { title: 'Haus releases', url: 'https://haus.example/releases#latest' },
                        ],
                        searches: [
                            {
                                action: {
                                    type: 'open_page',
                                    url: 'https://haus.example/changelog',
                                },
                                id: 'ws_2',
                            },
                        ],
                        text: 'Haus ships on Tuesdays.',
                    }),
            ],
            modelId: 'grok-4.7',
            webSearch: true,
        });

        expect(events.steps.slice(0, 2)).toEqual([
            {
                input: {},
                nativeName: 'web_search',
                providerExecuted: true,
                toolCallId: 'ws_2',
                toolName: 'webSearch',
                type: 'tool-call',
            },
            {
                nativeName: 'web_search',
                output: {
                    query: null,
                    sources: [
                        { title: null, url: 'https://haus.example/changelog' },
                        { title: 'Haus releases', url: 'https://haus.example/releases' },
                    ],
                },
                providerExecuted: true,
                toolCallId: 'ws_2',
                toolName: 'webSearch',
                type: 'tool-result',
            },
        ]);
    });

    test('on a connection with search off, no hosted tool is sent and web_search answers that search is not configured', async () => {
        const { events, requests } = await searchTurn({
            answers: [searchCall, () => responsesAnswer({ text: 'I could not search.' })],
            modelId: 'grok-4.7',
            webSearch: false,
        });

        expect(toolsOf(requests[0]?.body ?? {})).toEqual([...baseTools, 'function web_search']);
        expect(requests[1]?.body.input).toContainEqual({
            call_id: 'call_1',
            output: webSearchNotConfigured,
            type: 'function_call_output',
        });
        expect(events.steps).toContainEqual({
            isError: true,
            output: webSearchNotConfigured,
            toolCallId: 'call_1|fc_1',
            toolName: 'web_search',
            type: 'tool-result',
        });
    });
});

const baseTools = [
    'function bash',
    'function str_replace_based_edit_tool',
    'function browser',
    'function desktop',
    'function execute',
    'function process_read',
    'function process_kill',
    'function subagent',
    'function web_fetch',
] as const;
