import { BubbleChatIcon } from '@hugeicons-pro/core-stroke-rounded';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { DecisionReply } from './decision-reply.tsx';
import type { Decision } from './decisions.fixture.ts';
import { useDecisionCaptain } from './use-decision-captain.ts';

export function DecisionChat({ decision }: { decision: Decision }) {
    const captain = useDecisionCaptain(decision.captain);
    const answer = decision.answer ?? decision.options[0] ?? '';
    const reply =
        answer === decision.options[0]
            ? decision.reply
            : `Got it: ${answer}. I'll take it from here and tell you when it's done.`;
    return (
        <div className="mx-auto flex min-h-0 w-full max-w-3xl flex-1 flex-col px-8">
            <div className="flex min-h-0 flex-1 flex-col justify-end gap-6 overflow-y-auto pb-6">
                <p className="text-muted text-center text-xs">Today · Private to you</p>
                <div className="bg-accent text-accent-foreground ms-auto flex max-w-md flex-col gap-2 rounded-2xl px-4 py-3">
                    <span className="flex items-center gap-1.5 text-xs opacity-80">
                        <Icon aria-hidden="true" icon={BubbleChatIcon} size={13} />
                        Decision
                    </span>
                    <span className="border-accent-foreground/40 border-s-2 ps-2.5 text-sm opacity-90">
                        {decision.question}
                    </span>
                    <span className="text-sm font-medium">{answer}</span>
                </div>
                <div className="flex gap-3">
                    <EntityAvatar name={captain.name} size={24} src={captain.avatarUrl} />
                    <div className="flex min-w-0 flex-col gap-1">
                        <span className="text-foreground text-sm font-medium">{captain.name}</span>
                        <p className="text-foreground text-base" data-selectable-text="">
                            {reply}
                        </p>
                    </div>
                </div>
            </div>
            <div className="pb-6">
                <DecisionReply
                    isWorking
                    onSend={() => undefined}
                    placeholder={`Reply to ${captain.name}…`}
                />
            </div>
        </div>
    );
}
