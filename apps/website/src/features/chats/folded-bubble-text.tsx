import { Button } from '@heroui/react';
import * as React from 'react';
import { useOverflow } from '../../hooks/use-overflow.ts';

export const BubbleFold = React.createContext(false);

export function useBubbleFolds() {
    return React.use(BubbleFold);
}

export function FoldedBubbleText({ children }: { children: React.ReactNode }) {
    const [open, setOpen] = React.useState(false);
    const { overflows, ref } = useOverflow<HTMLDivElement>(open);
    const textId = React.useId();
    return (
        <div data-folded={!open} data-slot="folded-bubble-text">
            <div className={open ? undefined : 'line-clamp-2'} id={textId} ref={ref}>
                {children}
            </div>
            {overflows && !open ? (
                <button
                    aria-controls={textId}
                    aria-expanded={false}
                    aria-label="Show more"
                    className="absolute inset-0 cursor-(--cursor-interactive) rounded-[inherit]"
                    onClick={() => setOpen(true)}
                    type="button"
                />
            ) : null}
            {open ? (
                <Button
                    aria-controls={textId}
                    aria-expanded
                    className="mt-1 -ml-2"
                    onPress={() => setOpen(false)}
                    size="sm"
                    variant="ghost"
                >
                    Show less
                </Button>
            ) : null}
        </div>
    );
}
