import type { FormPaint } from '../src/components/haus-ghost-figure.ts';
import { formDefs, formPaints } from './render-icon-mesh-form.ts';
import type { MeshBlob, RimStop } from './render-icon-mesh.ts';

export interface MeshFootprint {
    readonly canvas: { readonly height: number; readonly width: number };
    readonly content: {
        readonly bottom: number;
        readonly left: number;
        readonly right: number;
        readonly top: number;
    };
}

export interface MeshBase {
    readonly colors: readonly string[];
    readonly cx: number;
    readonly cy: number;
    readonly r: number;
}

export interface MeshGlaze {
    readonly feather: number;
    readonly path: string;
    readonly stops: readonly RimStop[];
    readonly y1: number;
    readonly y2: number;
}

export interface MeshCreases {
    readonly blur: number;
    readonly color: string;
    readonly opacity: number;
    readonly path: string;
    readonly width: number;
}

export interface MeshFigure {
    readonly base: MeshBase;
    readonly blobs: readonly MeshBlob[];
    readonly body: string;
    readonly creases: MeshCreases | null;
    readonly footprint: MeshFootprint;
    readonly form: readonly FormPaint[];
    readonly glaze: MeshGlaze | null;
    readonly patches: readonly MeshBlob[];
}

export function figureDefs(figure: MeshFigure, filterRegion: string): string {
    const { base, glaze, creases } = figure;
    const baseStops = base.colors
        .map(
            (color, index) =>
                `<stop offset="${index / (base.colors.length - 1)}" stop-color="${color}"/>`
        )
        .join('');
    return `<radialGradient id="figure-base" gradientUnits="userSpaceOnUse" cx="${base.cx}" cy="${base.cy}" r="${base.r}">${baseStops}</radialGradient>${
        glaze
            ? `<linearGradient id="figure-glaze" gradientUnits="userSpaceOnUse" x1="0" y1="${glaze.y1}" x2="0" y2="${glaze.y2}">${glaze.stops.map((stop) => `<stop offset="${stop.offset}" stop-color="${stop.color}"/>`).join('')}</linearGradient><filter id="figure-glaze-feather" ${filterRegion}><feGaussianBlur stdDeviation="${glaze.feather}"/></filter>`
            : ''
    }${
        creases
            ? `<filter id="figure-crease-blur" ${filterRegion}><feGaussianBlur stdDeviation="${creases.blur}"/></filter>`
            : ''
    }${formDefs(figure.form)}`;
}

export function figureOverlays(figure: MeshFigure): string {
    const { creases, glaze } = figure;
    return `${
        creases
            ? `<path d="${creases.path}" fill="none" stroke="${creases.color}" stroke-width="${creases.width}" stroke-linecap="round" opacity="${creases.opacity}" filter="url(#figure-crease-blur)"/>`
            : ''
    }${glaze ? `<path d="${glaze.path}" fill="url(#figure-glaze)" filter="url(#figure-glaze-feather)"/>` : ''}${formPaints(figure.form, figure.body)}`;
}
