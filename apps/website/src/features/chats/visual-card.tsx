import {
    agentHtmlSandbox,
    buildVisualSrcDoc,
    clampVisualHeight,
    visualHeights,
} from '@haus/api/widgets/visual/frame';
import * as React from 'react';
import { agentHtmlColorScheme, agentHtmlTokenDeclarations } from '../../agent-html/tokens.ts';
import { useVisualContentHeight } from './use-visual-content-height.ts';

const streamingRedrawMs = 300;

export function VisualCard({
    html,
    open = false,
    title,
}: {
    html: string;
    open?: boolean;
    title?: string;
}) {
    const displayHtml = useThrottledValue(html, open ? streamingRedrawMs : 0);
    const tokensCss = useVisualTokens();
    const containerRef = React.useRef<HTMLDivElement | null>(null);
    const frameRef = React.useRef<HTMLIFrameElement | null>(null);
    const contentHeight = useVisualContentHeight({
        containerRef,
        frameRef,
        html: displayHtml,
        streaming: open || displayHtml !== html,
    });
    const height = clampVisualHeight(contentHeight ?? visualHeights.fallback);

    return (
        <div className="w-full max-w-[46rem] min-w-0" ref={containerRef}>
            <iframe
                className="block w-full border-0 bg-transparent"
                ref={frameRef}
                sandbox={agentHtmlSandbox}
                srcDoc={buildVisualSrcDoc(displayHtml, tokensCss, agentHtmlColorScheme())}
                style={{ height }}
                title={title ?? 'Visual'}
            />
        </div>
    );
}

function useThrottledValue<Value>(value: Value, delayMs: number): Value {
    const [throttled, setThrottled] = React.useState(value);
    const lastUpdateRef = React.useRef(0);

    React.useEffect(() => {
        if (delayMs <= 0) {
            setThrottled(value);
            return;
        }
        const elapsed = Date.now() - lastUpdateRef.current;
        if (elapsed >= delayMs) {
            lastUpdateRef.current = Date.now();
            setThrottled(value);
            return;
        }
        const timer = setTimeout(() => {
            lastUpdateRef.current = Date.now();
            setThrottled(value);
        }, delayMs - elapsed);
        return () => clearTimeout(timer);
    }, [delayMs, value]);

    return throttled;
}

// WARNING: An effect-time srcdoc update can race the iframe's first navigation and leave a tokenless document; snapshot tokens during render.
function useVisualTokens() {
    const [tokens, setTokens] = React.useState(() => agentHtmlTokenDeclarations());

    React.useEffect(() => {
        const observer = new MutationObserver(() => setTokens(agentHtmlTokenDeclarations()));
        observer.observe(document.documentElement, {
            attributeFilter: ['data-theme', 'data-color-theme'],
            attributes: true,
        });
        return () => observer.disconnect();
    }, []);

    return tokens;
}
