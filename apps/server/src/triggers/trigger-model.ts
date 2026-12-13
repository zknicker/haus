import { randomBytes } from 'node:crypto';
import type {
    Trigger,
    TriggerFireErrorCode,
    TriggerRequestRefusal,
    TriggerStatus,
} from '@haus/api';
import { triggerSecretPrefix } from '@haus/api';
import { hashComputerSecret } from '../computers/service.ts';
import { type GithubTriggerRow, toGithubTriggerView } from '../github/github-trigger-view.ts';
import type { triggersTable } from '../postgres/schema.ts';
import { triggerUrl } from './trigger-url.ts';

export interface TriggerClock {
    now(): Date;
}

export class TriggerNotFoundError extends Error {
    constructor(message = 'That trigger is not owned by this Agent.') {
        super(message);
        this.name = 'TriggerNotFoundError';
    }
}

export class TriggerRefusedError extends Error {
    constructor(
        readonly code: TriggerFireErrorCode,
        message: string
    ) {
        super(message);
        this.name = 'TriggerRefusedError';
    }
}

export class TriggerAccessDeniedError extends Error {
    constructor() {
        super('A Server Owner or Admin is required to operate triggers.');
        this.name = 'TriggerAccessDeniedError';
    }
}

export function mintTriggerSecret() {
    return `${triggerSecretPrefix}${randomBytes(32).toString('base64url')}`;
}

export function hashTriggerSecret(secret: string) {
    return hashComputerSecret(secret);
}

export function readBearerSecret(header: string | string[] | undefined) {
    const value = Array.isArray(header) ? header[0] : header;
    if (typeof value !== 'string' || !value.startsWith('Bearer ')) {
        return null;
    }
    const secret = value.slice(7).trim();
    return secret.startsWith(triggerSecretPrefix) && secret.length > triggerSecretPrefix.length
        ? secret
        : null;
}

export class TriggerRequestRefusedError extends Error {
    constructor(
        readonly code: TriggerRequestRefusal,
        message: string
    ) {
        super(`${code}: ${message}`);
        this.name = 'TriggerRequestRefusedError';
    }
}

export interface TriggerViewContext {
    createdByHandle: string | null;
    github: GithubTriggerRow | null;
    origin: string;
    ownerHandle: string;
}

export function toTrigger(trigger: typeof triggersTable.$inferSelect, context: TriggerViewContext) {
    const base = {
        anchorChatId: trigger.anchorChatId,
        anchorMessageId: trigger.anchorMessageId,
        createdAt: trigger.createdAt.toISOString(),
        createdByHandle: trigger.createdByUserId ? context.createdByHandle : null,
        createdByUserId: trigger.createdByUserId,
        disabledAt: trigger.disabledAt?.toISOString() ?? null,
        fireCount: trigger.fireCount,
        id: trigger.id,
        instruction: trigger.instruction,
        lastFiredAt: trigger.lastFiredAt?.toISOString() ?? null,
        ownerAgentId: trigger.ownerAgentId,
        ownerHandle: context.ownerHandle,
        status: trigger.status as TriggerStatus,
        title: trigger.title,
        updatedAt: trigger.updatedAt.toISOString(),
        version: trigger.version,
    };
    if (trigger.kind === 'webhook') {
        return {
            ...base,
            kind: 'webhook',
            url: triggerUrl(context.origin, trigger.id),
        } satisfies Trigger;
    }
    if (!context.github) {
        throw new Error(`GitHub Trigger ${trigger.id} has no stored configuration.`);
    }
    return {
        ...base,
        github: toGithubTriggerView(context.github),
        kind: 'github',
    } satisfies Trigger;
}

export function requireWebhookTrigger(trigger: Trigger) {
    if (trigger.kind !== 'webhook') {
        throw new TriggerRequestRefusedError(
            'trigger_has_no_secret',
            'A GitHub Trigger has no URL and no secret to rotate.'
        );
    }
    return trigger;
}
