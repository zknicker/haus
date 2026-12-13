import { GHOST_FIGURE } from './haus-ghost-figure.ts';
import { HausFigureMark, type HausMarkProps } from './haus-ghost-mark.tsx';

export function HausGhost(props: HausMarkProps) {
    return <HausFigureMark figure={GHOST_FIGURE} {...props} />;
}
