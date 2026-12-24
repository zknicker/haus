const appSource = /(?:^|\/)apps\/website\/src\//u;
const literalTextSize = /(?:^|[\s:!])text-\[(?:length:)?[\d.]+(?:px|rem|em|pt)\]/u;

export const noLiteralTextSize = {
    meta: {
        type: 'problem',
        messages: {
            literalTextSize:
                'Use a text size from the scale (text-xs, text-sm, text-base, text-lg and up), so the app keeps one set of sizes and the Text size setting reaches this text.',
        },
    },
    create(context) {
        if (!appSource.test(context.filename.replaceAll('\\', '/'))) {
            return {};
        }
        const check = (node, text) => {
            if (typeof text === 'string' && literalTextSize.test(text)) {
                context.report({ messageId: 'literalTextSize', node });
            }
        };
        return {
            Literal: (node) => check(node, node.value),
            TemplateElement: (node) => check(node, node.value.raw),
        };
    },
};
