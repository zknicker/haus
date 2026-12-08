import { type ComponentPropsWithoutRef, useId } from 'react';
import { cn } from '../lib/utils.ts';
import type { GlassFigure, GlassPiece } from './haus-ghost-figure.ts';
import { ghostGlassIds } from './haus-ghost-glass-defs.tsx';
import { HausGhostGlass } from './haus-ghost-glass.tsx';
import { VIEWBOX_HEIGHT, VIEWBOX_WIDTH } from './haus-ghost-paths.ts';
import './haus-ghost.css';
import './haus-ghost-pieces.css';

export type HausMarkProps = {
    fill?: MarkFill;
    animated?: boolean;
    tempo?: MarkTempo;
    size?: number;
    className?: string;
} & Omit<ComponentPropsWithoutRef<'svg'>, 'fill'>;

export function HausFigureMark({
    figure,
    fill = 'solid',
    animated = false,
    tempo = 'calm',
    size = 24,
    className,
    style,
    ...props
}: HausMarkProps & { figure: GlassFigure }) {
    const instanceId = useId().replaceAll(':', '');
    const iridescent = fill === 'iridescent';
    const drifting = iridescent && animated;
    const span = figure.frame?.scale ?? 1;
    const spanned = (side: number) => Math.round(side * span * 100) / 100;
    const pieces = figure.pieces ?? [];
    const decorative = props['aria-hidden'] === true || props['aria-hidden'] === 'true';

    return (
        <svg
            className={cn(
                'haus-ghost',
                iridescent && 'haus-ghost--iridescent',
                drifting && 'haus-ghost--animated',
                drifting && tempo === 'lively' && 'haus-ghost--lively',
                className
            )}
            role={decorative ? undefined : 'img'}
            style={{ height: size, width: (size * VIEWBOX_WIDTH) / VIEWBOX_HEIGHT, ...style }}
            viewBox={`${figure.frame?.x ?? 0} ${figure.frame?.y ?? 0} ${spanned(VIEWBOX_WIDTH)} ${spanned(VIEWBOX_HEIGHT)}`}
            xmlns="http://www.w3.org/2000/svg"
            {...props}
        >
            {decorative ? null : <title>Haus</title>}
            {iridescent ? (
                <>
                    <HausGhostGlass figure={figure} ids={ghostGlassIds(instanceId)} />
                    {pieces.map((piece) => (
                        <g
                            className="haus-ghost__piece"
                            key={piece.id}
                            transform={placement(piece)}
                        >
                            <HausGhostGlass
                                figure={piece.figure}
                                ids={ghostGlassIds(`${instanceId}-${piece.id}`)}
                            />
                        </g>
                    ))}
                </>
            ) : (
                <>
                    <path
                        className="haus-ghost__body"
                        d={figure.eyes ? `${figure.body} ${figure.eyes}` : figure.body}
                        fill="currentColor"
                        fillRule="evenodd"
                    />
                    {pieces.map((piece) => (
                        <path
                            className="haus-ghost__body"
                            d={piece.figure.body}
                            fill="currentColor"
                            key={piece.id}
                            transform={placement(piece)}
                        />
                    ))}
                </>
            )}
        </svg>
    );
}

function placement({ place }: GlassPiece) {
    return `translate(${place.x} ${place.y}) scale(${place.scale})`;
}

type MarkFill = 'solid' | 'iridescent';
type MarkTempo = 'calm' | 'lively';
