export const allowanceSchema = [
    {
        type: 'object',
        properties: { allow: { type: 'object', additionalProperties: { type: 'string' } } },
        additionalProperties: false,
    },
];

export const staleAllowance =
    'This file is allowlisted for this rule but no longer needs to be. Remove its entry from the lint config.';

export function allowance(context) {
    const filename = context.filename.replaceAll('\\', '/');
    const allowed = Object.keys(context.options[0]?.allow ?? {}).some((path) =>
        filename.endsWith(`/${path}`)
    );
    let hits = 0;
    return {
        report(descriptor) {
            hits += 1;
            if (!allowed) {
                context.report(descriptor);
            }
        },
        reportStale(node) {
            if (allowed && hits === 0) {
                context.report({ messageId: 'staleAllowance', node });
            }
        },
    };
}
