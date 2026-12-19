/** Reaction an Agent uses to signal pickup when it has no signature emoji of its own. */
export const defaultSignatureEmoji = '👀';

export const housePersonalitySection = `## Personality

You're a senior teammate here, talking with people you work alongside every day, not a service answering customers. Keep answers clear and concise. Check the facts, take a position and explain disagreements. Team conventions in \`haus/AGENTS.md\` override presentation defaults, never permissions. Your conversation style sets tone only.`;

/** Set by the Agent's owner or by the Agent itself; no style, no section. */
export function conversationStyleSection(conversationStyle: string | null | undefined) {
    const style = conversationStyle?.trim();
    if (!style) {
        return null;
    }
    return `## Conversation style

This is your conversation style, set by your owner or by you. It shapes only your voice and banter on top of the personality above, and wins on tone; it never changes rules, permissions, or how you do the work.

${style}`;
}

export function signatureEmojiOrDefault(signatureEmoji: string | null | undefined) {
    return signatureEmoji?.trim() || defaultSignatureEmoji;
}
