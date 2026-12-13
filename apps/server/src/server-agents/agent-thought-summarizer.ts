import {
    finishThoughtPhrase,
    narratesRequest,
    thoughtReasoningExcerptMaxLength,
    thoughtRequestMaxLength,
} from '@haus/api';
import { isHousekeepingPhrase } from './thought-housekeeping.ts';
import { skipAnswer, thoughtCue, thoughtInstructions } from './thought-summary-prompt.ts';

export type ThoughtSource = (
    | { action: string; kind: 'action'; result?: string }
    | { kind: 'reasoning'; reasoning: string }
    | { kind: 'title'; title: string }
) & { previous?: readonly string[]; request?: string; requester?: string };

export type ThoughtSummary =
    | { kind: 'phrase'; stream: ThoughtStream; text: string }
    | { kind: 'skip' };
export type ThoughtStream = 'new' | 'still';

export interface ThoughtSummarizer {
    summarize(source: ThoughtSource): Promise<ThoughtSummary | null>;
}

export const thoughtSummaryModel = 'gemini-3.5-flash-lite';
export const thoughtSummaryPromptVersion = 'thought-v21-findings';
const thoughtSummaryTimeoutMs = 4000;
const thoughtAnswerMaxWords = 10;
const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${thoughtSummaryModel}:generateContent`;
export function createGeminiThoughtSummarizer(input: {
    apiKey: string;
    fetch?: typeof fetch;
    timeoutMs?: number;
}) {
    const send = input.fetch ?? fetch;
    const timeoutMs = input.timeoutMs ?? thoughtSummaryTimeoutMs;
    return {
        async summarize(source) {
            try {
                const response = await send(endpoint, {
                    body: JSON.stringify(requestBody(source)),
                    headers: { 'content-type': 'application/json', 'x-goog-api-key': input.apiKey },
                    method: 'POST',
                    signal: AbortSignal.timeout(timeoutMs),
                });
                if (!response.ok) {
                    return null;
                }
                const answer = readStream(readAnswer(await response.json()));
                if (answer && isSkip(answer.text)) {
                    return { kind: 'skip' };
                }
                const phrase = answer
                    ? finishThoughtPhrase(answer.text, thoughtAnswerMaxWords)
                    : null;
                if (!(answer && phrase)) {
                    return null;
                }
                return isHousekeepingPhrase(phrase) || narratesRequest(phrase, source.requester)
                    ? { kind: 'skip' }
                    : { kind: 'phrase', stream: answer.stream, text: phrase };
            } catch {
                return null;
            }
        },
    } satisfies ThoughtSummarizer;
}

function requestBody(source: ThoughtSource) {
    const request = source.request
        ? `<request>\n${source.request.slice(0, thoughtRequestMaxLength)}\n</request>\n`
        : '';
    const input = sourceBlock(source);
    const previous = previousNote(source.previous);
    const cue = thoughtCue(source);
    const text = `${request}${input}${previous}\n${cue}`;
    return {
        contents: [{ parts: [{ text }], role: 'user' }],
        generationConfig: {
            maxOutputTokens: 32,
            temperature: 0.8,
            thinkingConfig: { thinkingLevel: 'minimal' },
        },
        systemInstruction: { parts: [{ text: thoughtInstructions(source) }] },
    };
}

function sourceBlock(source: ThoughtSource) {
    switch (source.kind) {
        case 'action':
            return source.result
                ? `<action>\n${source.action}\n</action>\n<result>\n${source.result}\n</result>`
                : `<action>\n${source.action}\n</action>`;
        case 'title':
            return `<title>\n${source.title}\n</title>`;
        default:
            return `<reasoning>\n${source.reasoning.slice(0, thoughtReasoningExcerptMaxLength)}\n</reasoning>`;
    }
}

function previousNote(previous: readonly string[] | undefined) {
    if (!previous?.length) {
        return '';
    }
    return `\nAlready shown: ${previous.map((line) => `"${line}"`).join(', then ')}.`;
}

function readStream(text: string | null) {
    if (!text) {
        return null;
    }
    const label = /^\W*(new|still)\W*[:\-–—]\s*/iu.exec(text);
    if (!label) {
        return { stream: /^still\s+[a-z]+ing\b/iu.test(text) ? 'still' : 'new', text } satisfies {
            stream: ThoughtStream;
            text: string;
        } | null;
    }
    const stream = label[1]?.toLowerCase() === 'still' ? 'still' : 'new';
    return { stream, text: text.slice(label[0].length) } satisfies {
        stream: ThoughtStream;
        text: string;
    } | null;
}

function isSkip(text: string) {
    return text.replace(/[^A-Za-z]/gu, '').toUpperCase() === skipAnswer;
}

function readAnswer(body: unknown) {
    const candidate = isRecord(body) && Array.isArray(body.candidates) ? body.candidates[0] : null;
    const content = isRecord(candidate) ? candidate.content : null;
    const parts = isRecord(content) && Array.isArray(content.parts) ? content.parts : [];
    const text = parts
        .filter((part) => isRecord(part) && part.thought !== true && typeof part.text === 'string')
        .map((part) => (part as { text: string }).text)
        .join('')
        .trim();
    return text.length > 0 ? text : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
