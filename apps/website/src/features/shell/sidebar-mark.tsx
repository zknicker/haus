import { Link } from 'react-router-dom';
import { HausMascot } from '../../components/haus-mascot.tsx';
import { useOptionalServerWorkState } from '../../hooks/agents/use-current-agent-activity.tsx';
import { serverRoute } from '../servers/server-routes.ts';
import { resolveAgentActivityGhostTempo } from './agent-activity-ghost-tempo.ts';

export function SidebarMark({ markHref, slug }: { markHref?: string; slug: string }) {
    const tempo = resolveAgentActivityGhostTempo(useOptionalServerWorkState());
    return (
        <Link
            aria-label="Haus"
            className="app-shell-titlebar-mark inline-flex rounded-md"
            to={markHref ?? serverRoute(slug)}
        >
            <HausMascot animated aria-hidden="true" fill="iridescent" size={22} tempo={tempo} />
        </Link>
    );
}
