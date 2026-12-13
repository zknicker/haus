import type { ComponentType } from 'react';
import { useColorThemeDefinition } from '../hooks/shell/use-color-theme.ts';
import type { ColorThemeDefinition } from '../lib/color-themes.ts';
import type { HausMarkProps } from './haus-ghost-mark.tsx';
import { HausGhost } from './haus-ghost.tsx';
import { HausPumpkin } from './haus-pumpkin.tsx';
import { HausSantaGhost } from './haus-santa-ghost.tsx';

export function HausMascot(props: HausMarkProps) {
    const Costume = costumes[useColorThemeDefinition().mascot];
    return <Costume {...props} />;
}

const costumes: Readonly<Record<ColorThemeDefinition['mascot'], ComponentType<HausMarkProps>>> = {
    ghost: HausGhost,
    pumpkin: HausPumpkin,
    santa: HausSantaGhost,
};
