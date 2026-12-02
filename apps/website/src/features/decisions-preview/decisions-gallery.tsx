import { buttonVariants, Card } from '@heroui/react';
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
import { SkipReasonPanel } from './skip-reason.tsx';

const [etsy, , , adBudget, nurseLife] = decisions;

export function DecisionsGallery() {
    const { slug = '' } = useParams();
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
                                          decision={etsy}
                                          isAddressee={false}
                                          key={JSON.stringify(state)}
                                          onAnswer={noop}
                                          onSkip={noop}
                                          state={state}
                                      />
                                  ))
                                : null}
                        </div>
                    </Scene>
                    <Scene id="skip" title="Skip with a reason">
                        <div className="flex max-w-[1180px] flex-wrap items-start gap-4">
                            {etsy ? (
                                <div className="w-[560px]">
                                    <DecisionCard
                                        decision={etsy}
                                        isSelected
                                        onAnswer={noop}
                                        onSkip={noop}
                                        threadHref={chatHref}
                                    />
                                </div>
                            ) : null}
                            <Card className="w-80">
                                <Card.Content>
                                    <SkipReasonPanel onSkip={noop} />
                                </Card.Content>
                            </Card>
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
                                        onSkip={noop}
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
    { kind: 'skipped', reason: 'Ask someone else: Ask Tiny instead' },
    { kind: 'withdrawn' },
    { kind: 'closed', reason: 'Zach left the server' },
    { kind: 'closed', reason: 'task archived' },
];

function noop() {
    return undefined;
}
