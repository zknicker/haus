import { EDGE_STOPS, GLASS, RIM_COLOR_STOPS } from './haus-ghost-palette.ts';
import { BODY_PATH, EYES_PATH } from './haus-ghost-paths.ts';

export interface GlassFigure {
    blobs: readonly MeshBlob[];
    body: string;
    edgeStops: readonly { color: string; offset: number; opacity: number }[];
    eye: string;
    eyes?: string;
    form?: readonly FormPaint[];
    frame?: { scale?: number; x: number; y: number };
    patches?: readonly MeshBlob[];
    pieces?: readonly GlassPiece[];
    ribs?: { color: string; path: string };
    rimStops: readonly { color: string; offset: number }[];
    scatter: {
        colors: readonly [string, string, string];
        cx: number;
        cy: number;
        r: number;
    };
    speculars: readonly Specular[];
    tint?: {
        path: string;
        stops: readonly { color: string; offset: number }[];
        y1: number;
        y2: number;
    };
}

export interface GlassPiece {
    figure: GlassFigure;
    id: string;
    place: { scale: number; x: number; y: number };
}

export const FORM_BODY = 'BODY';

export interface FormStop {
    color: string;
    offset: number;
    opacity: number;
}

export type FormGradient =
    | { kind: 'linear'; stops: readonly FormStop[]; x1: number; x2: number; y1: number; y2: number }
    | { kind: 'radial'; cx: number; cy: number; r: number; stops: readonly FormStop[] };

export interface FormPaint {
    blur: number;
    d: string;
    id: string;
    mode: 'fill' | 'stroke';
    opacity: number;
    paint: FormGradient | string;
    width?: number;
}

export interface MeshBlob {
    color: string;
    cx: number;
    cy: number;
    drift: 'azure' | 'violet' | 'rose';
    id: string;
    opacity: number;
    r: number;
}

export interface Specular {
    angle: number;
    cx: number;
    cy: number;
    rx: number;
    ry: number;
    weight: number;
}

export const GHOST_FIGURE: GlassFigure = {
    body: BODY_PATH,
    eyes: EYES_PATH,
    eye: GLASS.eye,
    scatter: {
        colors: [GLASS.highlight, GLASS.highlight, GLASS.highlight],
        cx: 70,
        cy: 76,
        r: 140,
    },
    rimStops: RIM_COLOR_STOPS,
    edgeStops: EDGE_STOPS,
    blobs: [
        {
            id: 'azure',
            drift: 'azure',
            color: GLASS.meshAzure,
            cx: 154,
            cy: 68,
            r: 50,
            opacity: 0.78,
        },
        {
            id: 'violet',
            drift: 'violet',
            color: GLASS.meshViolet,
            cx: 110,
            cy: 142,
            r: 39,
            opacity: 0.66,
        },
        {
            id: 'rose',
            drift: 'rose',
            color: GLASS.meshRose,
            cx: 163,
            cy: 187,
            r: 42,
            opacity: 0.74,
        },
    ],
    speculars: [
        { cx: 62, cy: 40, rx: 24, ry: 7.5, angle: -40, weight: 1 },
        { cx: 44, cy: 74, rx: 11, ry: 5, angle: -66, weight: 0.6 },
    ],
};
