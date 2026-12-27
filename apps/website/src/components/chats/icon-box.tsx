import type { IconSvgElement } from '@hugeicons/react';
import { cn } from '../../lib/utils.ts';
import { identityMarkRadius } from '../ui/entity-avatar.tsx';
import { Icon } from '../ui/icon.tsx';
import { getChannelColorStyle } from './channel-color-options.ts';

const iconBoxVariants = {
    badge: { boxClassName: 'chip-mark', iconSize: 13 },
    header: { boxSize: 48, iconSize: 24 },
    inline: { boxSize: 20, iconSize: 14 },
    modal: { boxClassName: 'size-10 rounded-3xl', iconSize: 20 },
    preview: { boxSize: 44, iconSize: 22 },
    reference: { boxSize: 18, iconSize: 13 },
    sidebar: { boxClassName: 'channel-icon-box--sidebar', boxSize: 24, iconSize: 16 },
    topbar: { boxSize: 24, iconSize: 16 },
} as const;

export type IconBoxSize = keyof typeof iconBoxVariants;

export function IconBox({
    className,
    color,
    glyph,
    size,
}: {
    className?: string;
    color?: string | null;
    glyph: IconSvgElement | null;
    size: IconBoxSize;
}) {
    const variant = iconBoxVariants[size];
    const boxStyle =
        'boxSize' in variant
            ? {
                  borderRadius: identityMarkRadius(variant.boxSize),
                  height: variant.boxSize,
                  width: variant.boxSize,
              }
            : undefined;

    return (
        <span
            aria-hidden="true"
            className={cn(
                'channel-icon-box flex shrink-0 items-center justify-center',
                'boxClassName' in variant ? variant.boxClassName : undefined,
                className
            )}
            style={{ ...boxStyle, ...getChannelColorStyle(color) }}
        >
            {glyph ? (
                <Icon
                    className="shrink-0"
                    icon={glyph}
                    size={variant.iconSize}
                    style={{ height: variant.iconSize, width: variant.iconSize }}
                />
            ) : null}
        </span>
    );
}
