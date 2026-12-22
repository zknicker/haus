import { allowance, allowanceSchema, staleAllowance } from './allowance.mjs';

const computerSource = /(?:^|\/)apps\/computer\//u;
const testFile = /\.test\.tsx?$/u;
const modelSdk =
    /^(?:@anthropic-ai\/sdk|@anthropic-ai\/claude-agent-sdk|openai|ai|@ai-sdk\/[^/]+|@google\/genai|@google\/generative-ai|@mariozechner\/pi-ai|@mariozechner\/pi-agent-core|@earendil-works\/[^/]+)(?:\/.*)?$/u;
const modelHost =
    /api\.anthropic\.com|api\.openai\.com|generativelanguage\.googleapis\.com|api\.x\.ai|openrouter\.ai\/api/u;

export const computerNoModelCalls = {
    meta: {
        type: 'problem',
        schema: allowanceSchema,
        messages: {
            modelSdk: 'Computer makes no model calls. Model SDKs belong to the runner.',
            modelHost: 'Computer makes no model calls. A model API host belongs to the runner.',
            staleAllowance,
        },
    },
    create(context) {
        const filename = context.filename.replaceAll('\\', '/');
        if (!computerSource.test(filename) || testFile.test(filename)) {
            return {};
        }
        const { report, reportStale } = allowance(context);
        const checkSource = (source) => {
            if (typeof source?.value === 'string' && modelSdk.test(source.value)) {
                report({ messageId: 'modelSdk', node: source });
            }
        };
        return {
            ImportDeclaration: (node) => checkSource(node.source),
            ExportAllDeclaration: (node) => checkSource(node.source),
            ExportNamedDeclaration: (node) => checkSource(node.source),
            ImportExpression: (node) => checkSource(node.source),
            Literal(node) {
                if (typeof node.value === 'string' && modelHost.test(node.value)) {
                    report({ messageId: 'modelHost', node });
                }
            },
            TemplateElement(node) {
                if (modelHost.test(node.value.cooked ?? '')) {
                    report({ messageId: 'modelHost', node });
                }
            },
            'Program:exit': reportStale,
        };
    },
};
