import { cn } from '../../lib/utils.ts';
import { identityMarkRadius } from '../ui/entity-avatar.tsx';
import { Icon } from '../ui/icon.tsx';
import { getChannelColorStyle } from './channel-color-options.ts';
import { useChannelIconGlyph } from './channel-icon-catalog.ts';

const channelIconBoxVariants = {
    badge: { boxClassName: 'chip-mark', iconSize: 13 },
    header: { boxSize: 48, iconSize: 24 },
    inline: { boxSize: 20, iconSize: 14 },
    modal: { boxClassName: 'size-10 rounded-3xl', iconSize: 20 },
    preview: { boxSize: 44, iconSize: 22 },
    reference: { boxSize: 18, iconSize: 13 },
    sidebar: { boxClassName: 'channel-icon-box--sidebar', boxSize: 24, iconSize: 16 },
    tab: { boxSize: 20, iconSize: 14 },
    topbar: { boxSize: 24, iconSize: 16 },
} as const;

export function ChannelIconBox({
    className,
    color,
    icon,
    iconClassName,
    size = 'sidebar',
}: {
    className?: string;
    color?: string | null;
    icon?: string | null;
    iconClassName?: string;
    size?: keyof typeof channelIconBoxVariants;
}) {
    const variant = channelIconBoxVariants[size];
    const glyph = useChannelIconGlyph(icon);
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
                    className={cn('shrink-0', iconClassName)}
                    icon={glyph}
                    size={variant.iconSize}
                    style={{ height: variant.iconSize, width: variant.iconSize }}
                />
            ) : null}
        </span>
    );
}
