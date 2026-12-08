import {
    FORM_BODY,
    type FormGradient,
    type FormPaint,
    type FormStop,
    type MeshBlob,
} from './haus-ghost-figure.ts';
import {
    PUMPKIN_CENTRE_RIB_PATH,
    PUMPKIN_RIBS_PATH,
    PUMPKIN_STEM_PATH,
} from './haus-pumpkin-paths.ts';

export const PUMPKIN_RIB = '#e2531a';

export const CENTRE_CREASE_EYE_EASE = 0;

export const CENTRE_CREASE_EASE_SPAN = {
    y1: 50,
    top: 74,
    holdTop: 86,
    holdBottom: 124,
    bottom: 136,
    y2: 185,
} as const;

export interface RibStroke {
    readonly blur: number;
    readonly opacity: number;
    readonly width: number;
}

export const MARK_RIB: RibStroke = { blur: 5, opacity: 0.65, width: 12 };

const EMBER = '#b8340a';
const UMBER = '#6e2406';
const CROWN_LIGHT = '#ffe4b4';
const BOUNCE = '#ffb27a';
const STEM_LIGHT = '#d9f08c';
const STEM_DARK = '#1f3006';

const FIELD = 'M-40 -40H240V250H-40z';

export const PUMPKIN_PATCHES: readonly MeshBlob[] = [
    { id: 'amber', drift: 'azure', color: '#ffb02e', cx: 52, cy: 78, r: 32, opacity: 0.75 },
    { id: 'ember', drift: 'violet', color: '#ff5a14', cx: 30, cy: 150, r: 32, opacity: 0.7 },
    { id: 'coral', drift: 'rose', color: '#ff6a4e', cx: 112, cy: 160, r: 32, opacity: 0.7 },
    { id: 'magenta', drift: 'azure', color: '#ff3f8a', cx: 166, cy: 150, r: 24, opacity: 0.45 },
];

export function pumpkinForm(rib: RibStroke): readonly FormPaint[] {
    return [
        {
            id: 'centre-rib',
            d: PUMPKIN_CENTRE_RIB_PATH,
            mode: 'stroke',
            width: rib.width,
            blur: rib.blur,
            opacity: rib.opacity,
            paint: easedBehindEyes(PUMPKIN_RIB),
        },
        ...FORM_UNDER_RECESS,
        {
            id: 'centre-recess',
            d: PUMPKIN_CENTRE_RIB_PATH,
            mode: 'stroke',
            width: CREASE_RECESS.width,
            blur: CREASE_RECESS.blur,
            opacity: CREASE_RECESS.opacity,
            paint: easedBehindEyes(EMBER),
        },
        ...FORM_OVER_RECESS,
    ];
}

const CREASE_RECESS = {
    id: 'crease-recess',
    d: PUMPKIN_RIBS_PATH,
    mode: 'stroke',
    width: 16,
    blur: 6,
    opacity: 0.36,
    paint: EMBER,
} as const satisfies FormPaint;

const FORM_UNDER_RECESS: readonly FormPaint[] = [
    {
        id: 'core-shadow',
        d: FIELD,
        mode: 'fill',
        blur: 0,
        opacity: 1,
        paint: {
            kind: 'radial',
            cx: 64,
            cy: 66,
            r: 150,
            stops: ramp(EMBER, [
                [0, 0],
                [0.5, 0],
                [0.74, 0.26],
                [1, 0.5],
            ]),
        },
    },
    crown('crown-left', 24, 98, 26, 0.5),
    crown('crown-centre', 80, 86, 40, 0.42),
    crown('crown-right', 160, 96, 22, 0.24),
    CREASE_RECESS,
];

const FORM_OVER_RECESS: readonly FormPaint[] = [
    {
        id: 'crown-occlusion',
        d: ellipse(98, 56, 30, 9),
        mode: 'fill',
        blur: 4,
        opacity: 0.32,
        paint: UMBER,
    },
    {
        id: 'bounce',
        d: FORM_BODY,
        mode: 'stroke',
        width: 6,
        blur: 1.2,
        opacity: 0.7,
        paint: {
            kind: 'linear',
            x1: 50,
            y1: 50,
            x2: 180,
            y2: 190,
            stops: ramp(BOUNCE, [
                [0, 0],
                [0.55, 0],
                [0.8, 0.8],
                [1, 1],
            ]),
        },
    },
    {
        id: 'stem-cylinder',
        d: PUMPKIN_STEM_PATH,
        mode: 'fill',
        blur: 0,
        opacity: 1,
        paint: {
            kind: 'linear',
            x1: 80,
            y1: 36,
            x2: 117,
            y2: 47,
            stops: [
                { offset: 0, color: STEM_LIGHT, opacity: 0.32 },
                { offset: 0.38, color: STEM_LIGHT, opacity: 0 },
                { offset: 0.52, color: STEM_DARK, opacity: 0 },
                { offset: 1, color: STEM_DARK, opacity: 0.6 },
            ],
        },
    },
    {
        id: 'stem-occlusion',
        d: ellipse(98, 52.5, 20, 3.5),
        mode: 'fill',
        blur: 2,
        opacity: 0.45,
        paint: UMBER,
    },
];

export const PUMPKIN_FORM = pumpkinForm(MARK_RIB);

function easedBehindEyes(color: string): FormGradient | string {
    if (CENTRE_CREASE_EYE_EASE === 0) {
        return color;
    }
    const span = CENTRE_CREASE_EASE_SPAN;
    const at = (y: number) => Math.round(((y - span.y1) / (span.y2 - span.y1)) * 1000) / 1000;
    const eased = 1 - CENTRE_CREASE_EYE_EASE;
    return {
        kind: 'linear',
        x1: 0,
        y1: span.y1,
        x2: 0,
        y2: span.y2,
        stops: ramp(color, [
            [0, 1],
            [at(span.top), 1],
            [at(span.holdTop), eased],
            [at(span.holdBottom), eased],
            [at(span.bottom), 1],
            [1, 1],
        ]),
    };
}

function crown(id: string, cx: number, cy: number, r: number, strength: number): FormPaint {
    return {
        id,
        d: ellipse(cx, cy, r, r),
        mode: 'fill',
        blur: 0,
        opacity: strength,
        paint: {
            kind: 'radial',
            cx,
            cy,
            r,
            stops: ramp(CROWN_LIGHT, [
                [0, 1],
                [0.5, 0.5],
                [1, 0],
            ]),
        },
    };
}

function ramp(color: string, stops: readonly [number, number][]): FormStop[] {
    return stops.map(([offset, opacity]) => ({ color, offset, opacity }));
}

function ellipse(cx: number, cy: number, rx: number, ry: number) {
    return `M${cx - rx} ${cy}A${rx} ${ry} 0 1 0 ${cx + rx} ${cy}A${rx} ${ry} 0 1 0 ${cx - rx} ${cy}z`;
}
