import { type CheckoutSetups, createCheckoutSetups } from './checkout-setups.ts';

const attachments = new Map<string, CheckoutSetups>();

export function attachmentSetups(input: { dataRoot: string; serverId: string }) {
    const existing = attachments.get(input.serverId);
    if (existing) {
        return existing;
    }
    const created = createCheckoutSetups(input);
    attachments.set(input.serverId, created);
    return created;
}

export async function closeAttachmentSetups(serverId: string) {
    await attachments
        .get(serverId)
        ?.close()
        .catch((cause: unknown) => {
            console.error(
                `Setups of ${serverId} did not all end: ${cause instanceof Error ? cause.message : cause}`
            );
        });
}
