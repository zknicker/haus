import { Segment } from '@heroui-pro/react';
import * as React from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { inboxRoute } from '../servers/server-routes.ts';
import { PageBand } from '../shell/page-band.tsx';
import type { ChatDecisionState } from './decision-chat-card.tsx';
import { DecisionChatScene } from './decision-chat-scene.tsx';

export function InboxChatPage() {
    const { slug = '' } = useParams();
    const [params, setParams] = useSearchParams();
    useWindowTitle('#shop');
    const viewer = params.get('as') === 'ada' ? 'ada' : 'zach';
    const state = readState(params);
    const setState = React.useCallback(
        (next: ChatDecisionState) => {
            setParams((current) => writeState(current, next), { replace: true });
        },
        [setParams]
    );
    return (
        <section aria-label="#shop" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail
                    crumbs={[{ href: inboxRoute(slug), label: 'Inbox' }]}
                    current="#shop"
                />
                <PageBand.Controls>
                    <Segment
                        aria-label="Viewing as"
                        onSelectionChange={(key) =>
                            setParams(
                                (current) => {
                                    const next = new URLSearchParams(current);
                                    next.set('as', String(key));
                                    return next;
                                },
                                { replace: true }
                            )
                        }
                        selectedKey={viewer}
                        size="sm"
                    >
                        <Segment.Item id="zach">As Zach</Segment.Item>
                        <Segment.Item id="ada">As Ada</Segment.Item>
                    </Segment>
                    <Segment
                        aria-label="Decision state"
                        onSelectionChange={(key) => setState(sceneStates[String(key) as SceneKey])}
                        selectedKey={sceneKey(state)}
                        size="sm"
                    >
                        <Segment.Item id="open">Open</Segment.Item>
                        <Segment.Item id="answered">Answered</Segment.Item>
                        <Segment.Item id="skipped">Skipped</Segment.Item>
                        <Segment.Item id="withdrawn">Withdrawn</Segment.Item>
                        <Segment.Item id="left">Closed</Segment.Item>
                    </Segment>
                </PageBand.Controls>
            </PageBand>
            <DecisionChatScene onStateChange={setState} state={state} viewer={viewer} />
        </section>
    );
}

type SceneKey = 'answered' | 'left' | 'open' | 'skipped' | 'withdrawn';

const sceneStates: Record<SceneKey, ChatDecisionState> = {
    answered: { answer: 'Enroll all five', kind: 'answered' },
    left: { kind: 'closed', reason: 'Zach left the server' },
    open: { kind: 'open' },
    skipped: { kind: 'skipped', reason: 'Ask Tiny instead' },
    withdrawn: { kind: 'withdrawn' },
};

function sceneKey(state: ChatDecisionState) {
    return (state.kind === 'closed' ? 'left' : state.kind) satisfies SceneKey;
}

function readState(params: URLSearchParams) {
    const states: Record<string, ChatDecisionState> = {
        answered: { answer: params.get('answer') || 'Enroll all five', kind: 'answered' },
        archived: { kind: 'closed', reason: 'task archived' },
        left: { kind: 'closed', reason: 'Zach left the server' },
        skipped: { kind: 'skipped', reason: params.get('reason') || 'Ask Tiny instead' },
        withdrawn: { kind: 'withdrawn' },
    };
    const open: ChatDecisionState = { kind: 'open' };
    return states[params.get('state') ?? ''] ?? open;
}

function writeState(current: URLSearchParams, state: ChatDecisionState) {
    const next = new URLSearchParams(current);
    next.delete('answer');
    next.delete('reason');
    next.set('state', state.kind === 'closed' ? 'left' : state.kind);
    if (state.kind === 'answered') {
        next.set('answer', state.answer);
    }
    if (state.kind === 'skipped') {
        next.set('reason', state.reason);
    }
    return next;
}
