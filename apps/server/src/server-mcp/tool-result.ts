interface McpToolResult {
    content: unknown[];
    isError?: unknown;
    structuredContent?: unknown;
}

export function narrowMcpToolResult(result: unknown) {
    const record = asToolResult(result);
    if (!record || record.isError === true || !hasStructuredContent(record)) {
        return result;
    }
    const content = record.content.filter((block) => !isTextBlock(block));
    return content.length === record.content.length ? result : { ...record, content };
}

function asToolResult(result: unknown) {
    if (typeof result !== 'object' || result === null) {
        return null;
    }
    const record = result as McpToolResult;
    return (Array.isArray(record.content) ? record : null) satisfies McpToolResult | null;
}

function hasStructuredContent(record: McpToolResult) {
    return record.structuredContent !== undefined && record.structuredContent !== null;
}

function isTextBlock(block: unknown) {
    return (
        typeof block === 'object' && block !== null && (block as { type?: unknown }).type === 'text'
    );
}
