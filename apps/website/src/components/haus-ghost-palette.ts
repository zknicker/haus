export const GLASS = {
    highlight: '#fff',
    edgeCool: '#8d92c5',
    azure: '#00baff',
    violet: '#a551ff',
    rose: '#ff43a6',
    roseLight: '#ff78bd',
    meshAzure: '#00adff',
    meshViolet: '#9539ff',
    meshRose: '#ff43a6',
    eye: '#1f1d24',
} as const;

export interface FadeStop {
    gray: string;
    offset: number;
}

export const SCATTER_PROFILE = [
    { offset: 0, falloff: '--haus-ghost-scatter-peak' },
    { offset: 0.6, falloff: '--haus-ghost-scatter-mid' },
    { offset: 1, falloff: '--haus-ghost-scatter-outer' },
] as const;

export const RIM_COLOR_STOPS = [
    { offset: 0, color: GLASS.azure },
    { offset: 0.32, color: GLASS.violet },
    { offset: 0.58, color: GLASS.rose },
    { offset: 0.86, color: GLASS.rose },
    { offset: 1, color: GLASS.roseLight },
] as const;

export const EDGE_STOPS = [
    { offset: 0, color: GLASS.edgeCool, opacity: 0.9 },
    { offset: 0.38, color: GLASS.azure, opacity: 1 },
    { offset: 0.68, color: GLASS.violet, opacity: 1 },
    { offset: 1, color: GLASS.rose, opacity: 1 },
] as const;

export const SIDE_FADE: readonly FadeStop[] = [
    { offset: 0, gray: '#262626' },
    { offset: 0.3, gray: '#4d4d4d' },
    { offset: 0.65, gray: '#d0d0d0' },
    { offset: 1, gray: '#fff' },
];

export const DOME_FADE: readonly FadeStop[] = [
    { offset: 0, gray: '#fff' },
    { offset: 0.34, gray: '#dedede' },
    { offset: 0.72, gray: '#4a4a4a' },
    { offset: 1, gray: '#363636' },
];

export const RIM_MASK_FLOOR = '#3e3e3e';
