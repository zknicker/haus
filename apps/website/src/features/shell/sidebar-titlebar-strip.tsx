import { Link } from 'react-router-dom';
import { HausMascot } from '../../components/haus-mascot.tsx';
import { useOptionalServerWorkState } from '../../hooks/agents/use-current-agent-activity.tsx';
import { serverRoute } from '../servers/server-routes.ts';
import { resolveAgentActivityGhostTempo } from './agent-activity-ghost-tempo.ts';

/**
 * The strip the web reserves above the sidebar's navigation, and the Haus mark
 * that rides in it. `shell.css` gives it the navigation's leading edge. The
 * desktop hides it: its window band holds the traffic lights instead.
 *
 * `leadsWithMark` is the platform fork, and the whole of it. The macOS desktop
 * already has something leading this line: the traffic lights, which the strip
 * exists to clear. Putting the mark after them read as a second row of chrome,
 * so there the mark stays where it has always been — on the Inbox row. The web has nothing up there, so the mark takes
 * the corner a wordmark would.
 *
 * On the web the mark is also the way home: a plain link to the Inbox, the way
 * a wordmark in a product's corner is. It navigates and does nothing else —
 * no hover treatment, nothing that reads as a button — and being a real link
 * it earns a real tab stop, which `:focus-visible` paints. The ghost itself
 * stays `aria-hidden`; the link carries the name, and that name is "Haus",
 * the product mark and the breadcrumb's own leading crumb. Naming it for its
 * destination instead put two tab stops called "Inbox", 40px apart, pointing
 * at the same page.
 *
 * The mark always wears the app-icon mesh, and its drift speed is the Server's
 * live-work tell — a slow shimmer while the Server is quiet, noticeably quicker
 * while any Agent works.
 */
export function SidebarTitlebarStrip({
    leadsWithMark,
    markHref,
    slug,
}: {
    leadsWithMark: boolean;
    markHref?: string;
    slug: string;
}) {
    const tempo = resolveAgentActivityGhostTempo(useOptionalServerWorkState());

    return (
        <div className="app-shell-titlebar-strip">
            {leadsWithMark ? (
                <Link
                    aria-label="Haus"
                    className="app-shell-titlebar-mark inline-flex rounded-md"
                    to={markHref ?? serverRoute(slug)}
                >
                    {/* 22, the same box the mark takes on the Inbox row's icon
                        column on the macOS desktop, so the ghost is one size
                        everywhere it appears. 24 was tried to match the band
                        rule's identity-mark box beside the 18px gear glyph;
                        Zach read it as bigger, not heavier, and the one-size
                        rule matters more than the weight. */}
                    <HausMascot
                        animated
                        aria-hidden="true"
                        fill="iridescent"
                        size={22}
                        tempo={tempo}
                    />
                </Link>
            ) : null}
        </div>
    );
}
