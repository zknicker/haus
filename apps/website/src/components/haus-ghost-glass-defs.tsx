import type { GlassFigure } from './haus-ghost-figure.ts';
import {
    DOME_FADE,
    type FadeStop,
    RIM_MASK_FLOOR,
    SCATTER_PROFILE,
    SIDE_FADE,
} from './haus-ghost-palette.ts';
import { VIEWBOX_HEIGHT, VIEWBOX_WIDTH } from './haus-ghost-paths.ts';

export interface GhostGlassIds {
    clip: string;
    coreBlur: string;
    domeMask: string;
    edge: string;
    haloBlur: string;
    interior: string;
    lightBlur: string;
    meshBlur: string;
    rimBlur: string;
    rimColor: string;
    rimMask: string;
    sideMask: string;
    tint: string;
    tintClip: string;
}

export function ghostGlassIds(instanceId: string) {
    const name = (part: string) => `haus-ghost-${part}-${instanceId}`;

    return {
        clip: name('clip'),
        coreBlur: name('core-blur'),
        domeMask: name('dome'),
        edge: name('edge'),
        haloBlur: name('halo-blur'),
        interior: name('interior'),
        lightBlur: name('light-blur'),
        meshBlur: name('mesh-blur'),
        rimBlur: name('rim-blur'),
        rimColor: name('rim-color'),
        rimMask: name('rim-mask'),
        sideMask: name('side-mask'),
        tint: name('tint'),
        tintClip: name('tint-clip'),
    } satisfies GhostGlassIds;
}

export function GlassDefs({ figure, ids }: { figure: GlassFigure; ids: GhostGlassIds }) {
    return (
        <defs>
            <clipPath id={ids.clip}>
                <path d={figure.body} />
            </clipPath>
            {figure.tint ? (
                <>
                    <clipPath id={ids.tintClip}>
                        <path d={figure.tint.path} />
                    </clipPath>
                    <linearGradient
                        gradientUnits="userSpaceOnUse"
                        id={ids.tint}
                        x1="0"
                        x2="0"
                        y1={figure.tint.y1}
                        y2={figure.tint.y2}
                    >
                        {figure.tint.stops.map((stop) => (
                            <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
                        ))}
                    </linearGradient>
                </>
            ) : null}
            {BLURS.map((blur) => (
                <filter
                    filterUnits="userSpaceOnUse"
                    height={VIEWBOX_HEIGHT + 2 * FILTER_MARGIN}
                    id={ids[blur.id]}
                    key={blur.id}
                    width={VIEWBOX_WIDTH + 2 * FILTER_MARGIN}
                    x={-FILTER_MARGIN}
                    y={-FILTER_MARGIN}
                >
                    <feGaussianBlur stdDeviation={blur.deviation} />
                </filter>
            ))}
            <radialGradient
                cx={figure.scatter.cx}
                cy={figure.scatter.cy}
                gradientUnits="userSpaceOnUse"
                id={ids.interior}
                r={figure.scatter.r}
            >
                {SCATTER_PROFILE.map((stop, index) => (
                    <stop
                        key={stop.offset}
                        offset={stop.offset}
                        stopColor={figure.scatter.colors[index]}
                        style={{ stopOpacity: `var(${stop.falloff})` }}
                    />
                ))}
            </radialGradient>
            <linearGradient
                gradientUnits="userSpaceOnUse"
                id={ids.rimColor}
                x1="158"
                x2="86"
                y1="16"
                y2="200"
            >
                {figure.rimStops.map((stop) => (
                    <stop key={stop.offset} offset={stop.offset} stopColor={stop.color} />
                ))}
            </linearGradient>
            <linearGradient
                gradientUnits="userSpaceOnUse"
                id={ids.edge}
                x1="26"
                x2="164"
                y1="16"
                y2="192"
            >
                {figure.edgeStops.map((stop) => (
                    <stop
                        key={stop.offset}
                        offset={stop.offset}
                        stopColor={stop.color}
                        stopOpacity={stop.opacity}
                    />
                ))}
            </linearGradient>
            <FadeMask id={ids.sideMask} stops={SIDE_FADE} x1={18} x2={150} y1={14} y2={172} />
            <FadeMask id={ids.domeMask} stops={DOME_FADE} x1={14} x2={150} y1={40} y2={110} />
            <mask
                height={MASK_SPAN}
                id={ids.rimMask}
                maskUnits="userSpaceOnUse"
                width={MASK_SPAN}
                x={-MASK_MARGIN}
                y={-MASK_MARGIN}
            >
                <rect
                    fill={RIM_MASK_FLOOR}
                    height={MASK_SPAN}
                    width={MASK_SPAN}
                    x={-MASK_MARGIN}
                    y={-MASK_MARGIN}
                />
                <path
                    d={figure.body}
                    fill="none"
                    filter={`url(#${ids.rimBlur})`}
                    stroke="#fff"
                    strokeWidth={RIM_MASK_WIDTH}
                />
            </mask>
        </defs>
    );
}

function FadeMask({ id, stops, x1, x2, y1, y2 }: FadeMaskProps) {
    const gradientId = `${id}-fade`;

    return (
        <>
            <linearGradient
                gradientUnits="userSpaceOnUse"
                id={gradientId}
                x1={x1}
                x2={x2}
                y1={y1}
                y2={y2}
            >
                {stops.map((stop) => (
                    <stop key={stop.offset} offset={stop.offset} stopColor={stop.gray} />
                ))}
            </linearGradient>
            <mask
                height={MASK_SPAN}
                id={id}
                maskUnits="userSpaceOnUse"
                width={MASK_SPAN}
                x={-MASK_MARGIN}
                y={-MASK_MARGIN}
            >
                <rect
                    fill={`url(#${gradientId})`}
                    height={MASK_SPAN}
                    width={MASK_SPAN}
                    x={-MASK_MARGIN}
                    y={-MASK_MARGIN}
                />
            </mask>
        </>
    );
}

interface FadeMaskProps {
    id: string;
    stops: readonly FadeStop[];
    x1: number;
    x2: number;
    y1: number;
    y2: number;
}

const FILTER_MARGIN = 120;
const MASK_MARGIN = 60;
const MASK_SPAN = VIEWBOX_HEIGHT + 2 * MASK_MARGIN;

const BLURS = [
    { id: 'meshBlur', deviation: 22 },
    { id: 'rimBlur', deviation: 10 },
    { id: 'lightBlur', deviation: 5 },
    { id: 'coreBlur', deviation: 2 },
    { id: 'haloBlur', deviation: 2.5 },
] as const satisfies readonly { deviation: number; id: keyof GhostGlassIds }[];

const RIM_MASK_WIDTH = 40;
