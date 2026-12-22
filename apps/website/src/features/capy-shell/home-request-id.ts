import { type HomeAsk, planHomeTask } from './home-send.ts';

const requestIds = new Map<string, Map<string, string>>();

export function homeRequestId(draftKey: string, ask: Omit<HomeAsk, 'requestId'>) {
    const sent = requestIds.get(draftKey) ?? new Map<string, string>();
    const content = JSON.stringify(
        planHomeTask(
            { ...ask, requestId: '' },
            ask.attachments.map((attachment) => attachment.nonce)
        )
    );
    const requestId = sent.get(content) ?? crypto.randomUUID();
    requestIds.set(draftKey, sent.set(content, requestId));
    return requestId;
}

export function forgetHomeRequests(draftKey: string) {
    requestIds.delete(draftKey);
}
