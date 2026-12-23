import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArtifactTabStrip } from './chat-artifact-tab-strip.tsx';
import { getArtifactPanelTargetKey, type HausResourceTarget } from './haus-resource-link.ts';

const targets: HausResourceTarget[] = [
    { agentId: 'agent-1', kind: 'workspaceDirectory', path: '' },
    { agentId: 'agent-1', kind: 'workspaceFile', path: 'notes/NOTES.md' },
];

function renderStrip(activeKey: null | string) {
    return renderToStaticMarkup(
        <ArtifactTabStrip
            activeKey={activeKey}
            onCloseTarget={() => undefined}
            onSelectTarget={() => undefined}
            targets={targets}
        />
    );
}

test('artifact tabs expose selection state and a labelled close control per tab', () => {
    const markup = renderStrip(getArtifactPanelTargetKey(targets[1]));

    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('aria-label="Open workspace items"');
    expect(markup.match(/role="tab"/gu)).toHaveLength(2);
    expect(markup).toContain('aria-selected="true"');
    const closeLabels = Array.from(
        markup.matchAll(/<button\b[^>]*aria-label="(Close [^"]+)"/gu),
        (match) => match[1]
    );
    expect(closeLabels).toEqual(['Close Workspace', 'Close NOTES.md']);
    expect(markup).toContain('title="notes/NOTES.md"');
});

test('no artifact tab reads as selected when the pane has no active target', () => {
    expect(renderStrip(null)).not.toContain('aria-selected="true"');
});
