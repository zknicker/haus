import type { IconSvgElement } from '@hugeicons/react';
import { brandIconProps } from '../../shell/brand.ts';

export type SettingsIconComponent = IconSvgElement;

export function settingsAccentStyle() {
    return brandIconProps(true);
}
