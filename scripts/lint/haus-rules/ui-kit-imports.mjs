const freeIconsPackage = '@hugeicons/core-free-icons';
const foreignKit = /^(?:@radix-ui\/|radix-ui$|@base-ui-components\/|@base-ui\/)/u;

export const uiKitImports = {
    meta: {
        type: 'problem',
        messages: {
            freeIcons:
                'Import glyphs from @hugeicons-pro/core-stroke-rounded, not @hugeicons/core-free-icons.',
            foreignKit:
                'The App builds on HeroUI v3 (@heroui/react, @heroui-pro/react) and the react-aria-components it wraps. Do not import {{source}} directly; use the HeroUI component, or react-aria-components when HeroUI has no part for it.',
        },
    },
    create(context) {
        const check = (source) => {
            const value = source?.value;
            if (value === freeIconsPackage) {
                context.report({ messageId: 'freeIcons', node: source });
            } else if (typeof value === 'string' && foreignKit.test(value)) {
                context.report({ data: { source: value }, messageId: 'foreignKit', node: source });
            }
        };
        return {
            ExportAllDeclaration: (node) => check(node.source),
            ExportNamedDeclaration: (node) => check(node.source),
            ImportDeclaration: (node) => check(node.source),
            ImportExpression: (node) => check(node.source),
        };
    },
};
