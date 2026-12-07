import * as React from 'react';

interface TurnAvatarSlotValue {
    avatar: React.ReactNode;
    messageId: string;
}

const TurnAvatarSlotContext = React.createContext<TurnAvatarSlotValue | null>(null);

export function TurnAvatarSlotProvider({
    avatar,
    children,
    messageId,
}: {
    avatar: React.ReactNode;
    children: React.ReactNode;
    messageId: string | null;
}) {
    const value = React.useMemo(
        () => (messageId ? { avatar, messageId } : null),
        [avatar, messageId]
    );

    return <TurnAvatarSlotContext value={value}>{children}</TurnAvatarSlotContext>;
}

export function useTurnAvatarFor(messageId: string | undefined) {
    const slot = React.use(TurnAvatarSlotContext);

    return slot && messageId === slot.messageId ? slot.avatar : null;
}
