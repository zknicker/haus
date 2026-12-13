import type { GlassFigure } from './haus-ghost-figure.ts';
import { GlassForm, GlassPatches } from './haus-ghost-form.tsx';
import { type GhostGlassIds, GlassDefs } from './haus-ghost-glass-defs.tsx';
import { GLASS } from './haus-ghost-palette.ts';
import { VIEWBOX_HEIGHT, VIEWBOX_WIDTH } from './haus-ghost-paths.ts';

export function HausGhostGlass({ figure, ids }: { figure: GlassFigure; ids: GhostGlassIds }) {
    const body = figure.body;

    return (
        <>
            <GlassDefs figure={figure} ids={ids} />
            <path
                className="haus-ghost__halo"
                d={body}
                fill="none"
                filter={`url(#${ids.haloBlur})`}
                stroke={`url(#${ids.rimColor})`}
            />
            <g clipPath={`url(#${ids.clip})`}>
                <rect
                    className="haus-ghost__interior"
                    fill={`url(#${ids.interior})`}
                    height={VIEWBOX_HEIGHT}
                    width={VIEWBOX_WIDTH}
                    x="0"
                    y="0"
                />
                <GlassPatches figure={figure} ids={ids} />
                {figure.ribs ? (
                    <path
                        className="haus-ghost__ribs"
                        d={figure.ribs.path}
                        fill="none"
                        filter={`url(#${ids.lightBlur})`}
                        stroke={figure.ribs.color}
                    />
                ) : null}
                {figure.tint ? (
                    <rect
                        className="haus-ghost__tint"
                        clipPath={`url(#${ids.tintClip})`}
                        fill={`url(#${ids.tint})`}
                        height={VIEWBOX_HEIGHT}
                        width={VIEWBOX_WIDTH}
                        x="0"
                        y="0"
                    />
                ) : null}
                <g mask={`url(#${ids.sideMask})`}>
                    <g mask={`url(#${ids.rimMask})`}>
                        <g filter={`url(#${ids.meshBlur})`}>
                            {figure.blobs.map((blob) => (
                                <circle
                                    className={`haus-ghost__blob haus-ghost__blob--${blob.drift}`}
                                    cx={blob.cx}
                                    cy={blob.cy}
                                    fill={blob.color}
                                    fillOpacity={blob.opacity}
                                    key={blob.id}
                                    r={blob.r}
                                />
                            ))}
                        </g>
                    </g>
                    <path
                        className="haus-ghost__rim-color"
                        d={body}
                        fill="none"
                        filter={`url(#${ids.rimBlur})`}
                        stroke={`url(#${ids.rimColor})`}
                    />
                </g>
                <GlassForm figure={figure} ids={ids} />
                <g mask={`url(#${ids.domeMask})`}>
                    <path
                        className="haus-ghost__rim-light"
                        d={body}
                        fill="none"
                        filter={`url(#${ids.lightBlur})`}
                        stroke={GLASS.highlight}
                    />
                    <path
                        className="haus-ghost__rim-core"
                        d={body}
                        fill="none"
                        filter={`url(#${ids.coreBlur})`}
                        stroke={GLASS.highlight}
                    />
                </g>
                {figure.speculars.map((spot) => (
                    <ellipse
                        className="haus-ghost__specular"
                        cx={spot.cx}
                        cy={spot.cy}
                        fill={GLASS.highlight}
                        fillOpacity={spot.weight}
                        filter={`url(#${ids.lightBlur})`}
                        key={spot.cx}
                        rx={spot.rx}
                        ry={spot.ry}
                        transform={`rotate(${spot.angle} ${spot.cx} ${spot.cy})`}
                    />
                ))}
            </g>
            <path className="haus-ghost__edge" d={body} fill="none" stroke={`url(#${ids.edge})`} />
            {figure.eyes ? (
                <path className="haus-ghost__eyes" d={figure.eyes} fill={figure.eye} />
            ) : null}
        </>
    );
}
