import type { GlassPiece } from '../src/components/haus-ghost-figure.ts';
import { SANTA_GLASS } from '../src/components/haus-santa-ghost-palette.ts';
import type { MeshFootprint } from './render-icon-mesh-figure.ts';
import { type EdgeVeil, ICON_PROFILE, type IconProfile, type RimStop } from './render-icon-mesh.ts';

interface PieceTuning {
    readonly base: readonly string[] | null;
    readonly blobOpacity: number;
    readonly edgeVeil: EdgeVeil | null;
    readonly rimOpacity: number;
    readonly rimStops: readonly RimStop[] | null;
}

const BRIM: PieceTuning = {
    base: null,
    blobOpacity: 0.45,
    edgeVeil: null,
    rimOpacity: 0.32,
    rimStops: ICON_PROFILE.rimStops,
};
const POM: PieceTuning = { ...BRIM, blobOpacity: 0.6, rimOpacity: 0.4 };

const CONE: PieceTuning = {
    base: ['#f51a2e', '#d80a26', SANTA_GLASS.crimson],
    blobOpacity: 1,
    edgeVeil: { width: 31, blur: 13, opacity: 0.1, axis: { x1: 40, y1: 50, x2: 170, y2: 185 } },
    rimOpacity: 0.7,
    rimStops: null,
};

const PIECE_TUNING: Readonly<Record<string, PieceTuning>> = { brim: BRIM, cone: CONE, pom: POM };

export function nightcapProfile(piece: GlassPiece, footprint: MeshFootprint) {
    const tuning = PIECE_TUNING[piece.id];
    if (!tuning) {
        throw new Error(`christmas icon: no tuning for the ${piece.id} piece`);
    }
    const { blobs, body, form, rimStops, scatter } = piece.figure;

    return {
        blobOverrides: {},
        core: null,
        edgeVeil: tuning.edgeVeil,
        figure: {
            base: {
                colors: tuning.base ?? scatter.colors,
                cx: scatter.cx,
                cy: scatter.cy,
                r: scatter.r,
            },
            blobs: blobs.map(({ color, cx, cy, id, opacity, r }) => ({
                color,
                cx,
                cy,
                id,
                opacity: opacity * tuning.blobOpacity,
                r,
            })),
            body,
            creases: null,
            footprint,
            form: form ?? [],
            glaze: null,
            patches: [],
        },
        rimOpacity: tuning.rimOpacity,
        rimStops: (tuning.rimStops ?? rimStops).map(({ color, offset }) => ({ color, offset })),
    } satisfies IconProfile;
}
