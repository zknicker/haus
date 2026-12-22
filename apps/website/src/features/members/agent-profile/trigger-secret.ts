import * as React from 'react';
import { useHeld } from '../../../hooks/use-held.ts';
import type { TriggerSheetMode } from './agent-trigger-model.ts';
import type { TriggerMintedSecret } from './trigger-webhook-card.tsx';

export function useTriggerSecret(mode: TriggerSheetMode | null) {
    const [minted, setMinted] = React.useState<TriggerMintedSecret | null>(null);
    const secret = mode?.kind === 'detail' && mode.trigger.id === minted?.triggerId ? minted : null;
    if (secret !== minted) {
        setMinted(null);
    }
    return { reveal: setMinted, secret };
}

export function useSecretWhileClosing(isOpen: boolean, secret: TriggerMintedSecret | null) {
    return useHeld(isOpen ? { secret } : null)?.secret ?? null;
}
