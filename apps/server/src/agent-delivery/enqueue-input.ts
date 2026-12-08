import type { AddressedReason, TaskDeliveryMode } from '@haus/api';

export interface EnqueueInput {
    addressedReason?: AddressedReason | null;
    agentId: string;
    chatId: string | null;
    content: string;
    createdAt?: Date;
    dedupeKey: string;
    /** How a message reaches a Task agent; everything else is `steer` (ADR 0062). */
    delivery?: TaskDeliveryMode;
    mentioned?: boolean;
    sequence?: number;
    serverId: string;
    source?: string;
    taskFollowReactivated?: boolean;
}
