import { useParams, useSearchParams } from 'react-router-dom';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { PageBand } from '../shell/page-band.tsx';
import { DecisionsGallery } from './decisions-gallery.tsx';
import { DecisionsHome } from './decisions-home.tsx';
import { inboxChatRoute } from './decisions-routes.ts';
import { InboxChatPage } from './inbox-chat-page.tsx';

export function DecisionsPreviewPage() {
    const params = useParams();
    const scene = params['*'] ?? '';
    if (scene === 'chat') {
        return <InboxChatPage />;
    }
    if (scene === 'gallery') {
        return <DecisionsGallery />;
    }
    return <InboxHomePage />;
}

function InboxHomePage() {
    const { slug = '' } = useParams();
    const [params] = useSearchParams();
    useWindowTitle('Inbox');
    return (
        <section aria-label="Inbox" className="flex min-h-0 flex-1 flex-col">
            <PageBand>
                <PageBand.Trail current="Inbox" />
            </PageBand>
            <DecisionsHome
                chatHref={(decision) => inboxChatRoute(slug, decision)}
                forceEmpty={params.get('empty') === '1'}
                initialId={params.get('d')}
            />
        </section>
    );
}
