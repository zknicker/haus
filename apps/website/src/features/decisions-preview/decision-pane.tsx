import { Link } from '@heroui/react';
import * as React from 'react';
import { DecisionByline } from './decision-byline.tsx';
import { DecisionKeysLine } from './decision-filters.tsx';
import { DecisionMedia } from './decision-media.tsx';
import { DecisionOptions } from './decision-options.tsx';
import { DecisionReply } from './decision-reply.tsx';
import { DecisionSkip } from './decision-skip.tsx';
import type { Decision } from './decisions.fixture.ts';

export function DecisionPane({
    decision,
    isSkipping,
    onAnswer,
    onSkip,
    onSkippingChange,
}: {
    decision: Decision;
    isSkipping: boolean;
    onAnswer: (answer: string) => void;
    onSkip: () => void;
    onSkippingChange: (open: boolean) => void;
}) {
    const [showEarlier, setShowEarlier] = React.useState(false);
    const open = decision.status === 'open';
    return (
        <article
            aria-label={decision.question}
            className="flex w-full max-w-2xl flex-col gap-5 px-8 pt-5"
            data-decision-pane={decision.id}
        >
            <header className="flex items-center gap-2 text-sm">
                <DecisionByline className="text-foreground font-medium" decision={decision} />
                <span className="text-muted tabular-nums">{decision.age}</span>
                {decision.priority === 4 && open ? (
                    <span className="text-accent font-medium">· Due tonight</span>
                ) : null}
            </header>
            <div className="text-muted flex flex-col gap-1.5 text-sm">
                {showEarlier ? (
                    <blockquote className="border-separator border-s-2 ps-3">
                        {decision.earlier}
                    </blockquote>
                ) : (
                    <Link className="text-muted self-start" onPress={() => setShowEarlier(true)}>
                        Show 1 earlier message
                    </Link>
                )}
                <blockquote className="border-separator border-s-2 ps-3">{decision.ask}</blockquote>
            </div>
            <div className="flex flex-col gap-2">
                <h1 className="text-foreground text-2xl font-semibold tracking-tight">
                    {decision.question}
                </h1>
                <p className="text-foreground text-base" data-selectable-text="">
                    {decision.evidence}
                </p>
            </div>
            {decision.media ? <DecisionMedia media={decision.media} /> : null}
            {open ? (
                <>
                    <DecisionOptions onAnswer={onAnswer} options={decision.options} />
                    <DecisionReply onSend={onAnswer} />
                    <div className="-mt-2 flex items-center justify-between gap-3">
                        <DecisionSkip
                            isOpen={isSkipping}
                            onHide={onSkip}
                            onOpenChange={onSkippingChange}
                        />
                        <DecisionKeysLine />
                    </div>
                </>
            ) : (
                <p className="text-muted text-sm">{decision.progressNote}</p>
            )}
        </article>
    );
}
