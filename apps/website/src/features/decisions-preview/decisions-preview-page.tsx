import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { PageBand } from '../shell/page-band.tsx';
import { announceAnswer } from './announce-answer.ts';
import { DecisionListPane, useShownDecisions } from './decision-list.tsx';
import { DecisionPane } from './decision-pane.tsx';
import { DecisionsEmpty } from './decisions-empty.tsx';
import { decisionActions } from './decisions-store.ts';
import type { Decision, DecisionStatus } from './decisions.fixture.ts';
import { useDecisionKeys } from './use-decision-keys.ts';

export function DecisionsPreviewPage() {
    useWindowTitle('Decisions');
    const [params, setParams] = useSearchParams();
    const forceEmpty = params.get('empty') === '1';
    const [tab, setTab] = React.useState<DecisionStatus>('open');
    const [filter, setFilter] = React.useState('all');
    const [skipping, setSkipping] = React.useState(false);
    const listed = useShownDecisions(tab, filter);
    const shown = forceEmpty && tab === 'open' ? [] : listed;
    const selected = shown.find((decision) => decision.id === params.get('d')) ?? shown[0];

    const select = (id: string | undefined) => {
        setSkipping(false);
        setParams(id ? { d: id } : {}, { replace: true });
        if (id) {
            decisionActions.markRead(id);
            document
                .querySelector(`[data-decision-row="${id}"]`)
                ?.scrollIntoView({ block: 'nearest' });
        }
    };
    const leave = (decision: Decision) => {
        const index = shown.findIndex((entry) => entry.id === decision.id);
        select((shown[index + 1] ?? shown[index - 1])?.id);
    };
    const answer = (decision: Decision, text: string) => {
        leave(decision);
        decisionActions.answer(decision.id, text);
        announceAnswer(decision, text, () => select(decision.id));
    };
    const skip = (decision: Decision) => {
        leave(decision);
        decisionActions.skip(decision.id);
    };
    const isOpen = selected?.status === 'open';

    useDecisionKeys({
        onAnswer: (index) => {
            const option = selected?.options[index];
            if (selected && isOpen && option) {
                answer(selected, option);
            }
        },
        onMove: (step) => {
            const index = shown.findIndex((decision) => decision.id === selected?.id);
            select(shown[Math.min(Math.max(index + step, 0), shown.length - 1)]?.id);
        },
        onReply: () =>
            document
                .querySelector<HTMLElement>(
                    '[data-decision-pane] [data-slot="prompt-input-textarea"]'
                )
                ?.focus(),
        onSkip: () => isOpen && setSkipping(true),
    });

    return (
        <section aria-label="Decisions" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail current="Decisions" />
            </PageBand>
            <div className="flex min-h-0 flex-1">
                <DecisionListPane
                    filter={filter}
                    hideCounts={forceEmpty}
                    onFilterChange={setFilter}
                    onSelect={select}
                    onTabChange={(next) => {
                        setTab(next);
                        select(undefined);
                    }}
                    selectedId={selected?.id ?? null}
                    shown={shown}
                    tab={tab}
                />
                <div className="min-h-0 flex-1 overflow-y-auto pb-16 [scrollbar-gutter:stable]">
                    {selected ? (
                        <DecisionPane
                            decision={selected}
                            isSkipping={skipping}
                            key={selected.id}
                            onAnswer={(text) => answer(selected, text)}
                            onSkip={() => skip(selected)}
                            onSkippingChange={setSkipping}
                        />
                    ) : tab === 'open' ? (
                        <DecisionsEmpty />
                    ) : null}
                </div>
            </div>
        </section>
    );
}
