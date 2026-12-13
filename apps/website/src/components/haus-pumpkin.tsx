import { cn } from '../lib/utils.ts';
import { HausFigureMark, type HausMarkProps } from './haus-ghost-mark.tsx';
import { PUMPKIN_FIGURE } from './haus-pumpkin-palette.ts';

export function HausPumpkin({ className, ...props }: HausMarkProps) {
    return (
        <HausFigureMark
            className={cn('haus-ghost--pumpkin', className)}
            figure={PUMPKIN_FIGURE}
            {...props}
        />
    );
}
