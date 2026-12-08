export function automationReplyLine(fireId: string): string {
    return `reply with: --cause ${fireId} on haus message send (a fire is not a message: it takes no claim, so do not create one)`;
}
