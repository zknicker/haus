import { createHash } from 'node:crypto';
import { decisionEvidenceSchema } from '@haus/api';
import {
    type Client,
    withInputRequired,
    isInputRequiredResult,
} from '@modelcontextprotocol/client';
import * as z from 'zod';
import type { McpRequestOptions } from './tool-catalog.ts';

const choice = z.object({
    type: z.literal('string'),
    enum: z
        .array(z.string())
        .refine((options) => options.includes('ALLOW_ONCE') && options.includes('DENY_ONCE')),
    title: z.string().min(1),
});
const challenge = z.object({
    requestState: z.string().min(1).max(65536),
    inputRequests: z.strictObject({
        approval_choice: z.object({
            method: z.literal('elicitation/create'),
            params: z.object({
                mode: z.literal('form'),
                message: decisionEvidenceSchema,
                requestedSchema: z.object({
                    type: z.literal('object'),
                    required: z.tuple([z.literal('approval_choice')]),
                    properties: z.strictObject({ approval_choice: choice }),
                }),
            }),
        }),
    }),
});
const googleResult = withInputRequired(
    z.object({
        content: z.array(z.unknown()),
        isError: z.boolean().optional(),
        structuredContent: z.unknown().optional(),
    })
);

export interface GoogleConsent {
    choice: 'ALLOW_ONCE' | 'DENY_ONCE';
    requestState: string;
}
export interface GoogleChallenge {
    binding: string;
    connectionId: string;
    operatorId: string;
    preview: string;
    requestState: string;
    title: string;
}
export type GoogleReview = (challenge: GoogleChallenge) => Promise<unknown>;

export function googleBinding(input: {
    agentId: string;
    connectionId: string;
    generation: string;
    grant: string;
    name: string;
    args: Record<string, unknown>;
}) {
    const canonical = JSON.stringify(input, (_key, value: unknown) => {
        if (!value || typeof value !== 'object' || Array.isArray(value)) {
            return value;
        }
        return Object.fromEntries(
            Object.entries(value).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        );
    });
    return createHash('sha256').update(canonical).digest('hex');
}

export function googleStopped(text: string) {
    return { isError: true, content: [{ type: 'text', text }] };
}

export async function callGoogleWorkspace(
    client: Pick<Client, 'request'>,
    tool: string,
    args: Record<string, unknown>,
    options: McpRequestOptions,
    consent?: GoogleConsent
) {
    const params = {
        name: tool,
        arguments: args,
        ...(consent
            ? {
                  requestState: consent.requestState,
                  inputResponses: {
                      approval_choice: {
                          action: 'accept',
                          content: { approval_choice: consent.choice },
                      },
                  },
              }
            : {}),
    };
    const result = await client.request({ method: 'tools/call', params }, googleResult, {
        ...options,
        allowInputRequired: true,
    });
    if (consent?.choice === 'DENY_ONCE') {
        return {
            kind: 'called',
            result: googleStopped('The person declined this Google action. Stop here.'),
        } as const;
    }
    if (!isInputRequiredResult(result)) {
        return { kind: 'called', result } as const;
    }
    const parsed = challenge.safeParse(result);
    if (!parsed.success || consent) {
        return {
            kind: 'called',
            result: googleStopped(
                'Google needs a review Haus cannot display in full. The action is blocked.'
            ),
        } as const;
    }
    const form = parsed.data.inputRequests.approval_choice.params;
    return {
        kind: 'challenge',
        preview: form.message,
        title: form.requestedSchema.properties.approval_choice.title,
        requestState: parsed.data.requestState,
    } as const;
}
