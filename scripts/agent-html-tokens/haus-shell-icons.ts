import { fileURLToPath } from 'node:url';
import { convertIcons } from '../../apps/ios-swift/scripts/hugeicon-paths.ts';
import { channelColorOptions } from '../../apps/website/src/components/chats/channel-color-options.ts';

export async function shellIcons() {
    const dist = new URL(
        '../../apps/website/node_modules/@hugeicons-pro/core-stroke-rounded/dist/esm/',
        import.meta.url
    );
    const { icons, empty, skipped } = await convertIcons(fileURLToPath(dist), [
        'Activity03Icon',
        'Add01Icon',
        'ArrowLeft01Icon',
        'ArrowRight01Icon',
        'Cancel01Icon',
        'CheckListIcon',
        'File01Icon',
        'Folder01Icon',
        'Globe02Icon',
        'HashtagIcon',
        'Home01Icon',
        'InboxIcon',
        'Search01Icon',
        'SidebarLeftIcon',
        'Task01Icon',
        'MoreHorizontalIcon',
    ]);
    if (empty.length || skipped.length) {
        throw new Error(`Missing shell glyphs: ${[...empty, ...skipped].join(', ')}`);
    }
    const paths = Object.entries(icons).map(([name, glyph]) => {
        const elements = glyph.map((path) => {
            const args = Object.entries(path).map(
                ([key, value]) => `${key}: ${JSON.stringify(value)}`
            );
            return `            .init(${args.join(', ')})`;
        });
        return `        "${name}": [\n${elements.join(',\n')}\n        ]`;
    });
    const colors = channelColorOptions.map(
        ({ id, lightValue, darkValue }) =>
            `        "${id}": (0x${lightValue.slice(1)}, 0x${darkValue.slice(1)})`
    );
    return `extension KitGlyph {
    static let icons: [String: [Path]] = [
${paths.join(',\n')}
    ]
    public static let projectColors: [String: (light: UInt32, dark: UInt32)] = [
${colors.join(',\n')}
    ]
}
`;
}
