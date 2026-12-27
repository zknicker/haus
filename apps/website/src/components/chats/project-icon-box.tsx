import { useProjectIconGlyph } from './channel-icon-catalog.ts';
import { IconBox, type IconBoxSize } from './icon-box.tsx';

export function ProjectIconBox({
    color,
    icon,
    size,
}: {
    color: string | null;
    icon: string | null;
    size: IconBoxSize;
}) {
    return <IconBox color={color} glyph={useProjectIconGlyph(icon)} size={size} />;
}
