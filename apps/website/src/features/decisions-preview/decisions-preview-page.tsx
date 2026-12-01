import { useParams, useSearchParams } from 'react-router-dom';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { PageBand } from '../shell/page-band.tsx';
import { DecisionChat } from './decision-chat.tsx';
import { DecisionsHome } from './decisions-home.tsx';
import { decisionChatRoute, decisionsRoute } from './decisions-routes.ts';
import { useDecisions } from './decisions-store.ts';

export function DecisionsPreviewPage() {
    const { slug = '' } = useParams();
    const [params] = useSearchParams();
    const chat = useDecisions().find((decision) => decision.id === params.get('chat'));
    const home = decisionsRoute(slug);
    useWindowTitle(chat ? chat.question : 'Decisions');
    return (
        <section aria-label="Decisions" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                {chat ? (
                    <PageBand.Trail
                        crumbs={[{ href: home, label: 'Decisions' }]}
                        current={chat.question}
                    />
                ) : (
                    <PageBand.Trail current="Decisions" />
                )}
            </PageBand>
            {chat ? (
                <DecisionChat decision={chat} key={chat.id} />
            ) : (
                <DecisionsHome chatHref={(id) => decisionChatRoute(slug, id)} />
            )}
        </section>
    );
}
