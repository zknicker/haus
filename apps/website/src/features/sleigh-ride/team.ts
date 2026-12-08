export const team = {
    cycle: 0.5,
    gap: 4,
    deerHeight: 17,
    pairs: 4,
    rank: 13,
    sleighWidth: 30,
} as const;

export const path = { amplitude: 4.5, speed: 180 } as const;

export const deerSheet = {
    cell: [66, 67],
    deer: [0, 1, 2, 3],
    rudolph: [4, 5, 6, 7],
} as const;

export const sleighSprite = { height: 131, width: 152 } as const;

export const reinAnchor = { x: 0.91, y: 0.64 } as const;

export const farDeer = { dx: -3.6, dy: -3.2, lag: 0.25 } as const;

export interface DeerPose {
    readonly cell: number;
    readonly x: number;
    readonly y: number;
}

export interface RankPose {
    readonly far: DeerPose | null;
    readonly lead: boolean;
    readonly near: DeerPose;
}

export interface TeamPose {
    readonly deer: { readonly height: number; readonly width: number };
    readonly nose: readonly [number, number];
    readonly ranks: readonly RankPose[];
    readonly reinFrom: readonly [number, number];
    readonly sleigh: {
        readonly height: number;
        readonly tilt: number;
        readonly width: number;
        readonly x: number;
        readonly y: number;
    };
}

export function teamLength(): number {
    return team.sleighWidth + team.gap + team.pairs * team.rank + deerWidth();
}

export function teamPose(
    t: number,
    x: number,
    baseY: number,
    amplitude: number = path.amplitude
): TeamPose {
    const deerHeight = team.deerHeight;
    const width = deerWidth();
    const sleighWidth = team.sleighWidth;
    const sleighHeight = (sleighWidth * sleighSprite.height) / sleighSprite.width;
    const wave = (at: number) => baseY + amplitude * Math.sin(at / 140 + 0.6);
    const slope = (at: number) => (amplitude * Math.cos(at / 140 + 0.6)) / 140;

    const ranks: RankPose[] = [];
    for (let index = 0; index <= team.pairs; index++) {
        const lead = index === team.pairs;
        const rankX = x + sleighWidth + team.gap + index * team.rank;
        const phase = rankPhase(index);
        const y = wave(rankX + width / 2) - deerHeight * 0.62 + strideBob(t, phase);
        const near = { cell: gallopCell(t, phase, lead), x: rankX, y };
        const far = lead
            ? null
            : {
                  cell: gallopCell(t, phase - farDeer.lag, false),
                  x: rankX + farDeer.dx,
                  y: y + farDeer.dy,
              };
        ranks.push({ far, lead, near });
    }

    const sleighY =
        wave(x + sleighWidth / 2) - sleighHeight * 0.55 + 0.9 * Math.sin(2 * Math.PI * t - 1.4);
    const tilt = Math.atan(slope(x)) * 0.6;
    const sleigh = { height: sleighHeight, tilt, width: sleighWidth, x, y: sleighY };
    const leadPose = ranks.at(-1)?.near ?? { cell: 0, x, y: sleighY };
    return {
        deer: { height: deerHeight, width },
        nose: [leadPose.x + width * 0.93, leadPose.y + deerHeight * 0.36],
        ranks,
        reinFrom: reinPoint(sleigh),
        sleigh,
    };
}

export function collarPoint(deer: DeerPose, size: TeamPose['deer']): [number, number] {
    return [deer.x + size.width * 0.62, deer.y + size.height * 0.6];
}

export function reinPoint(sleigh: TeamPose['sleigh']): [number, number] {
    const dx = (reinAnchor.x - 0.5) * sleigh.width;
    const dy = (reinAnchor.y - 0.5) * sleigh.height;
    const cos = Math.cos(sleigh.tilt);
    const sin = Math.sin(sleigh.tilt);
    return [
        sleigh.x + sleigh.width / 2 + dx * cos - dy * sin,
        sleigh.y + sleigh.height / 2 + dx * sin + dy * cos,
    ];
}

export function rankPhase(index: number): number {
    return -index * 0.25;
}

export function gallopCell(t: number, phase: number, rudolph: boolean): number {
    const frames = rudolph ? deerSheet.rudolph : deerSheet.deer;
    const progress = (((t / team.cycle + phase) % 1) + 1) % 1;
    return frames[Math.min(frames.length - 1, Math.floor(progress * frames.length))] ?? frames[0];
}

export function strideBob(t: number, phase: number): number {
    return -0.55 * Math.sin(2 * Math.PI * (t / team.cycle + phase));
}

function deerWidth(): number {
    return (deerSheet.cell[0] / deerSheet.cell[1]) * team.deerHeight;
}
