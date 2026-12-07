import * as React from 'react';

export function useLinkedDecision(input: {
    decisionIds: readonly string[] | undefined;
    land: (decisionId: string) => void;
    linkedId: string | null;
}) {
    const { decisionIds, linkedId } = input;
    const ready = decisionIds !== undefined;
    const present = linkedId !== null && (decisionIds?.includes(linkedId) ?? false);
    const landedFor = React.useRef<string | null>(null);
    const land = React.useEffectEvent((decisionId: string) => input.land(decisionId));

    React.useEffect(() => {
        if (!(ready && linkedId) || landedFor.current === linkedId) {
            return;
        }
        landedFor.current = linkedId;
        if (present) {
            land(linkedId);
        }
    }, [linkedId, present, ready]);
}
