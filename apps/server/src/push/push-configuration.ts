import { ApnsSender } from './apns-sender.ts';
import type { PushSender } from './push-sender.ts';

const appleTeamIdPattern = /^[A-Z0-9]{10}$/u;

export async function createPushSender(input: {
    keyId: string | undefined;
    privateKey: string | undefined;
    teamId: string | undefined;
}) {
    if (!(input.keyId && input.privateKey)) {
        return { sender: null, status: 'iPhone push disabled: APNs key not configured' } satisfies {
            sender: PushSender | null;
            status: string;
        };
    }
    if (!input.teamId) {
        return {
            sender: null,
            status: 'iPhone push disabled: APPLE_TEAM_ID not configured',
        } satisfies { sender: PushSender | null; status: string };
    }
    if (!appleTeamIdPattern.test(input.teamId)) {
        return {
            sender: null,
            status: 'iPhone push disabled: APPLE_TEAM_ID is not a 10-character Apple team id',
        } satisfies { sender: PushSender | null; status: string };
    }
    try {
        const sender = await ApnsSender.create({
            keyId: input.keyId,
            privateKey: input.privateKey,
            teamId: input.teamId,
        });
        return { sender, status: `iPhone push enabled: APNs key ${input.keyId}` } satisfies {
            sender: PushSender | null;
            status: string;
        };
    } catch (error) {
        const reason = error instanceof Error ? error.name : 'unknown error';
        return {
            sender: null,
            status: `iPhone push disabled: APNs key unreadable (${reason})`,
        } satisfies { sender: PushSender | null; status: string };
    }
}
