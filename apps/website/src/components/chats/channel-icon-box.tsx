import { HashtagIcon } from '@hugeicons-pro/core-solid-rounded';
import { IconBox, type IconBoxSize } from './icon-box.tsx';

export function ChannelIconBox({
    className,
    size = 'sidebar',
}: {
    className?: string;
    size?: IconBoxSize;
}) {
    return <IconBox className={className} glyph={HashtagIcon} size={size} />;
}
