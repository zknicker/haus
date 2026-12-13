const CONE = [
    'M146 4',
    'C143 -10 135 -20 124 -28.5',
    'C112 -37 98 -40 86 -39.5',
    'C70 -38.5 52 -31 38 -16',
    'C25 -2 15 18 11.5 40',
    'C9.5 52 9.5 62 11 70',
    'C14 76 22 80 30 75',
    'C31 70 32 66 33 62',
    'C48 34 90 10 146 4z',
].join(' ');

const BRIM = [
    'M33.9 32.9',
    'C40 23 52 12 68 5',
    'C84 -2 104 -6 126 -8.4',
    'C140 -9.5 151 -7 156 -3',
    'C161 1 162 15 157 21',
    'C150 25 140 20 126 19.2',
    'C106 18.5 86 23 68 31',
    'C52 38 42 49 37 61.5',
    'C34 65 29 61 30 54',
    'C30.4 46 30.8 38 33.9 32.9z',
].join(' ');

const POM = [
    'M-9.5 93',
    'C-9.5 80.85 0.35 71 12.5 71',
    'C24.65 71 34.5 80.85 34.5 93',
    'C34.5 105.15 24.65 115 12.5 115',
    'C0.35 115 -9.5 105.15 -9.5 93z',
].join(' ');

export const SANTA_PLACE = {
    cone: { scale: 0.74, x: 6.7, y: -55.5 },
    brim: { scale: 0.7, x: 28.1, y: -43.6 },
    pom: { scale: 0.235, x: -10.06, y: 69.03 },
} as const;

export const SANTA_CONE_PATH = intoPiece(CONE, SANTA_PLACE.cone);
export const SANTA_BRIM_PATH = intoPiece(BRIM, SANTA_PLACE.brim);
export const SANTA_POM_PATH = intoPiece(POM, SANTA_PLACE.pom);

export const SANTA_FRAME = { scale: 1.25, x: -26.7, y: -44 } as const;

function intoPiece(path: string, place: { scale: number; x: number; y: number }) {
    let index = 0;
    return path.replace(/-?\d+(?:\.\d+)?/g, (value) => {
        const origin = index % 2 === 0 ? place.x : place.y;
        index += 1;
        return String(Math.round(((Number(value) - origin) / place.scale) * 100) / 100);
    });
}
