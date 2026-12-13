import type { PushEnvironment, PushIssuePayload, PushNotificationPayload } from '@haus/api';

export interface PushDevice {
    bundleId: string;
    environment: PushEnvironment;
    token: string;
}

export interface PushRequest {
    collapseId: string;
    device: PushDevice;
    payload: PushIssuePayload | PushNotificationPayload;
}

export type PushOutcome =
    | { kind: 'delivered' }
    | { kind: 'device-gone'; reason: string }
    | { kind: 'rejected'; reason: string; status: number | null };

export interface PushSender {
    close(): Promise<void>;
    send(request: PushRequest): Promise<PushOutcome>;
}
