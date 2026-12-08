import { cn } from '../../lib/utils.ts';
import { identityMarkRadius } from './entity-avatar.tsx';

const markSize = 24;

export function ServerMark({ className, name }: { className?: string; name: string }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'bg-accent text-accent-foreground flex shrink-0 items-center justify-center text-xs font-semibold',
                className
            )}
            style={{
                borderRadius: identityMarkRadius(markSize),
                height: markSize,
                width: markSize,
            }}
        >
            {serverInitial(name)}
        </span>
    );
}

export function serverInitial(name: string): string {
    return (
        [...name.trim()].find((character) => /\p{L}|\p{N}/u.test(character))?.toUpperCase() ?? '?'
    );
}
