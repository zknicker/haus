import { agentInboxActivityKeySchema } from '@haus/api';

export interface InboxActivityPosition {
    createdAt: string;
    id: string;
}

const separator = '\u0000';
const createdAtPattern = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/u;
const base64urlPattern = /^[A-Za-z0-9_-]+$/u;

export function encodeInboxActivityKey(position: InboxActivityPosition) {
    return Buffer.from(`${position.createdAt}${separator}${position.id}`, 'utf8').toString(
        'base64url'
    );
}

export function decodeInboxActivityKey(key: string) {
    if (!(agentInboxActivityKeySchema.safeParse(key).success && base64urlPattern.test(key))) {
        return null;
    }
    const decoded = Buffer.from(key, 'base64url').toString('utf8');
    const parts = decoded.split(separator);
    if (parts.length !== 2) {
        return null;
    }
    const [createdAt = '', id = ''] = parts;
    if (!createdAtPattern.test(createdAt) || id.length === 0) {
        return null;
    }
    const position = { createdAt, id };
    return (
        encodeInboxActivityKey(position) === key ? position : null
    ) satisfies InboxActivityPosition | null;
}

export function compareInboxActivity(a: InboxActivityPosition, b: InboxActivityPosition) {
    if (a.createdAt !== b.createdAt) {
        return a.createdAt < b.createdAt ? 1 : -1;
    }
    if (a.id === b.id) {
        return 0;
    }
    return a.id < b.id ? 1 : -1;
}
