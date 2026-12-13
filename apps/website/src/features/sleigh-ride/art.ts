import deerSource from './assets/deer.webp';
import sleighSource from './assets/sleigh.webp';
import { dimSheet, type TeamArt } from './draw-team.ts';

let art: Promise<TeamArt | null> | null = null;

export function loadTeamArt() {
    art ??= decodeTeamArt();
    return art;
}

async function decodeTeamArt() {
    try {
        const [deer, sleigh] = await Promise.all([decode(deerSource), decode(sleighSource)]);
        const farDeer = dimSheet(deer);
        return farDeer ? { deer, farDeer, sleigh } : null;
    } catch {
        art = null;
        return null;
    }
}

async function decode(source: string) {
    const image = new Image();
    image.decoding = 'async';
    image.src = source;
    await image.decode();
    return image;
}
