import { expect, test } from 'bun:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { CaptainTabs } from './captain-tabs.tsx';
import { CrewTaskHoverCardView } from './crew-task-hover-card.tsx';

test('a Captain chat with no Task tab open is the plain chat, with no tab strip', () => {
    const markup = renderToStaticMarkup(
        <CaptainTabs captainId="agt_piper" captainName="Piper">
            <p>Captain transcript</p>
        </CaptainTabs>
    );

    expect(markup).toContain('Captain transcript');
    expect(markup).not.toContain('role="tablist"');
    expect(markup).not.toContain('Piper');
});

test('a Task tab previews its status, Machine and model', () => {
    const markup = renderToStaticMarkup(
        <CrewTaskHoverCardView
            machine="Mac mini"
            model="GPT-5.6 Sol"
            task={{
                activity: 'working',
                archivedAt: null,
                needsYou: false,
                title: 'Apply Michelle listing price',
            }}
        />
    );

    for (const fact of ['Apply Michelle listing price', 'Working', 'Mac mini · GPT-5.6 Sol']) {
        expect(markup).toContain(fact);
    }
});

test('an archived Task tab says so in place of its activity', () => {
    const markup = renderToStaticMarkup(
        <CrewTaskHoverCardView
            machine={null}
            model={null}
            task={{
                activity: 'idle',
                archivedAt: '2026-11-29T12:00:00.000Z',
                needsYou: false,
                title: 'Write the notes',
            }}
        />
    );

    expect(markup).toContain('Archived');
    expect(markup).not.toContain('Idle');
});
