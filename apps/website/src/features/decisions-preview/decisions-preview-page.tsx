import { useParams, useSearchParams } from 'react-router-dom';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { inboxRoute } from '../servers/server-routes.ts';
import { PageBand } from '../shell/page-band.tsx';
import { DecisionChat } from './decision-chat.tsx';
import { DecisionsHome } from './decisions-home.tsx';
import { decisionChatRoute } from './decisions-routes.ts';
import { useDecisions } from './decisions-store.ts';

export function DecisionsPreviewPage() {
    const { slug = '' } = useParams();
    const [params] = useSearchParams();
    const chat = useDecisions().find((decision) => decision.id === params.get('chat'));
    useWindowTitle(chat ? chat.question : 'Inbox');
    return (
        <section aria-label="Inbox" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                {chat ? (
                    <PageBand.Trail
                        crumbs={[{ href: inboxRoute(slug), label: 'Inbox' }]}
                        current={chat.question}
                    />
                ) : (
                    <PageBand.Trail current="Inbox" />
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
