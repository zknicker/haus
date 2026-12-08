import { CodeBlock } from '@heroui-pro/react/code-block';
import type * as React from 'react';
import { countCodeLines, maxHighlightedCodeLength } from '../../lib/code-language.ts';
import { cn } from '../../lib/utils.ts';
import { MicroLabel } from '../micro-label.tsx';

interface CompactCodeBlockProps {
    children?: React.ReactNode;
    code: string;
    copyLabel?: string;
    label: string;
    language?: string;
}

export function CompactCodeBlock({
    children,
    code,
    copyLabel,
    label,
    language = 'text',
}: CompactCodeBlockProps) {
    const lines = countCodeLines(code);
    const isPrompt = language === 'shellscript' && lines === 1 && !code.startsWith('$');

    return (
        <CodeBlock
            className={cn(
                'code-block--compact min-w-0',
                lines > 1 && 'code-block--numbered',
                isPrompt && 'code-block--prompt'
            )}
            style={{ '--code-line-digits': String(lines).length } as React.CSSProperties}
        >
            <CodeBlock.Header>
                <MicroLabel>{label}</MicroLabel>
                <CodeBlock.CopyButton
                    aria-label={copyLabel ?? `Copy ${label.toLowerCase()}`}
                    code={code}
                />
            </CodeBlock.Header>
            {children ?? <CompactCode code={code} language={language} />}
        </CodeBlock>
    );
}

export function CompactCode({
    className,
    code,
    id,
    language = 'text',
}: {
    className?: string;
    code: string;
    id?: string;
    language?: string;
}) {
    return (
        <CodeBlock.Code
            className={cn('cursor-text', className)}
            code={code}
            id={id}
            language={code.length > maxHighlightedCodeLength ? 'text' : language}
        />
    );
}
