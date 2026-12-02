import { buttonVariants } from '@heroui/react';
import { Link } from 'react-aria-components';
import { useParams } from 'react-router-dom';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { inboxRoute } from '../servers/server-routes.ts';
import { PageBand } from '../shell/page-band.tsx';
import { PageColumn } from '../shell/page-column.tsx';
import { DecisionCard } from './decision-card.tsx';
import { type ChatDecisionState, DecisionChatCard } from './decision-chat-card.tsx';
import { inboxChatRoute } from './decisions-routes.ts';
import { decisions } from './decisions.fixture.ts';
import { shippingDecision } from './gallery.fixture.ts';
import { NotificationMock } from './notification-mock.tsx';
import { useDecisionCaptain } from './use-decision-captain.ts';

const [etsy, , , adBudget, nurseLife] = decisions;

export function DecisionsGallery() {
    const { slug = '' } = useParams();
    const blippy = useDecisionCaptain('Blippy');
    useWindowTitle('Inbox gallery');
    const chatHref = inboxChatRoute(slug);
    return (
        <section aria-label="Inbox gallery" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail
                    crumbs={[{ href: inboxRoute(slug), label: 'Inbox' }]}
                    current="Gallery"
                />
            </PageBand>
            <div className="min-h-0 flex-1 overflow-y-auto">
                <PageColumn className="max-w-none gap-14 px-3 pt-1">
                    <Scene id="closed" title="Decision in a chat, closed and read-only">
                        <div className="grid max-w-[1180px] grid-cols-[repeat(auto-fill,minmax(420px,1fr))] items-start gap-4">
                            {etsy
                                ? closedStates.map((state) => (
                                      <DecisionChatCard
                                          addressee="Zach"
                                          captainAvatar={blippy.avatarUrl}
                                          decision={etsy}
                                          isAddressee={false}
                                          key={JSON.stringify(state)}
                                          onAnswer={noop}
                                          state={state}
                                      />
                                  ))
                                : null}
                        </div>
                    </Scene>
                    <Scene id="notification" title="Desktop notification">
                        <div className="flex flex-wrap items-center gap-6">
                            <NotificationMock
                                body="Join Etsy Cyber Specials before midnight?"
                                title="Blippy needs a decision"
                            />
                            <Link
                                className={buttonVariants({ size: 'sm', variant: 'secondary' })}
                                href={`${inboxRoute(slug)}?d=${etsy?.id ?? ''}`}
                            >
                                Click it: open the Inbox on this decision
                            </Link>
                        </div>
                    </Scene>
                    <Scene
                        id="edge"
                        title="Due labels, chart image, no media, two and four options"
                    >
                        <div className="grid max-w-[1180px] grid-cols-[repeat(auto-fill,minmax(520px,1fr))] items-start gap-4">
                            {[etsy, nurseLife, adBudget, shippingDecision].map((decision) =>
                                decision ? (
                                    <DecisionCard
                                        decision={decision}
                                        isSelected
                                        key={decision.id}
                                        onAnswer={noop}
                                        threadHref={chatHref}
                                    />
                                ) : null
                            )}
                        </div>
                    </Scene>
                </PageColumn>
            </div>
        </section>
    );
}

function Scene({ children, id, title }: { children: React.ReactNode; id: string; title: string }) {
    return (
        <section aria-labelledby={`scene-${id}`} className="flex flex-col gap-4" id={id}>
            <h2 className="text-foreground text-base font-semibold" id={`scene-${id}`}>
                {title}
            </h2>
            {children}
        </section>
    );
}

const closedStates: readonly ChatDecisionState[] = [
    { kind: 'open' },
    { answer: 'Enroll all five', kind: 'answered' },
    { answer: 'Ask Tiny instead', kind: 'answered' },
    { kind: 'withdrawn' },
    { kind: 'closed', reason: 'Zach left the server' },
    { kind: 'closed', reason: 'task archived' },
];

function noop() {
    return undefined;
}
