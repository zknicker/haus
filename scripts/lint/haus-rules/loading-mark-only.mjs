const loadingMarkFile = /(?:^|\/)apps\/website\/src\/components\/ui\/loading-mark\.tsx$/u;
const loaderNames = new Map([
    ['@heroui/react', 'Spinner'],
    ['@heroui-pro/react', 'Loader'],
]);

export const loadingMarkOnly = {
    meta: {
        type: 'problem',
        messages: {
            loadingMark:
                "Use LoadingMark from components/ui/loading-mark.tsx, the app's one loading indicator, not {{name}}.",
        },
    },
    create(context) {
        if (loadingMarkFile.test(context.filename.replaceAll('\\', '/'))) {
            return {};
        }
        const check = (node) => {
            const name = loaderNames.get(packageOf(node.source?.value));
            if (!name) {
                return;
            }
            for (const specifier of node.specifiers ?? []) {
                const imported = specifier.imported ?? specifier.local;
                if (imported?.name === name || imported?.value === name) {
                    context.report({ data: { name }, messageId: 'loadingMark', node: specifier });
                }
            }
        };
        return {
            ExportNamedDeclaration: check,
            ImportDeclaration: check,
        };
    },
};

function packageOf(source) {
    if (typeof source !== 'string') {
        return undefined;
    }
    return [...loaderNames.keys()].find((name) => source === name || source.startsWith(`${name}/`));
}
