import * as React from 'react';

interface LogSituation {
    groupMode: boolean;
    hasPendingPrompt: boolean;
    isActive: boolean;
    thinkingOnly: boolean;
}

export function useWorkingLogOpen(situation: LogSituation, inferOpen: () => boolean) {
    const forcedOpen = forceOpen(situation);
    const [open, setOpen] = React.useState(() => forcedOpen ?? inferOpen());
    const key = JSON.stringify(situation);
    const [heldKey, setHeldKey] = React.useState(key);
    if (heldKey !== key) {
        setHeldKey(key);
        setOpen(forcedOpen ?? open);
    }
    return [open, setOpen] as const;
}

function forceOpen({ groupMode, hasPendingPrompt, isActive, thinkingOnly }: LogSituation) {
    if (groupMode) {
        return hasPendingPrompt ? true : null;
    }
    if (isActive) {
        return true;
    }
    return thinkingOnly ? false : null;
}
