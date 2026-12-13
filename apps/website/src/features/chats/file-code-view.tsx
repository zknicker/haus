import { CodeBlock } from '@heroui-pro/react/code-block';
import type { CSSProperties } from 'react';
import {
    SelectionQuoteContainer,
    type SelectionQuoteSource,
} from '../../components/quote/selection-quote.tsx';
import { codeHighlightLanguage, countCodeLines } from '../../lib/code-language.ts';

export function FileCodeView({
    content,
    path,
    quoteSource,
}: {
    content: string;
    path: string;
    quoteSource: SelectionQuoteSource;
}) {
    const digits = String(countCodeLines(content)).length;

    return (
        <div
            className="code-pane h-full min-h-0 overflow-y-auto"
            style={{ '--code-line-digits': digits } as CSSProperties}
        >
            <SelectionQuoteContainer source={quoteSource}>
                <CodeBlock className="code-block--numbered">
                    <CodeBlock.Code
                        code={content}
                        language={codeHighlightLanguage(path, content)}
                    />
                </CodeBlock>
            </SelectionQuoteContainer>
        </div>
    );
}
