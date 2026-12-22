import { Link, type LinkProps, useParams } from 'react-router-dom';
import { showCaptainPanel, useOpenCaptain } from '../../hooks/agents/use-open-captain.ts';
import { usePreloadAgentProfile } from '../../hooks/members/use-preload-agent-profile.ts';
import { usePressNavigation } from '../../hooks/shell/use-press-navigation.ts';
import { type CaptainDrill, captainSectionForDrill } from '../agent-panel/agent-panel-model.ts';
import { captainChatRoute } from '../agent-panel/captain-chat-route.ts';
import { agentProfileRoute } from '../servers/server-routes.ts';

export function AgentProfileLink({
    agentId,
    drill,
    onFocus,
    onMouseEnter,
    ...props
}: Omit<LinkProps, 'onClick' | 'to'> & { agentId: string; drill?: CaptainDrill }) {
    const { slug = '' } = useParams();
    const openCaptain = useOpenCaptain();
    const preload = usePreloadAgentProfile(agentId);
    const chatHref = captainChatRoute(slug, agentId);
    const href = drill ? agentProfileRoute(slug, agentId, captainSectionForDrill(drill)) : chatHref;
    const pressRef = usePressNavigation(chatHref, () => {
        preload();
        showCaptainPanel(agentId, { drill });
    });

    return (
        <Link
            {...props}
            onClick={(event) => {
                if (event.button !== 0 || event.shiftKey || event.altKey) {
                    return;
                }
                event.preventDefault();
                openCaptain(agentId, { drill });
            }}
            onFocus={(event) => {
                preload();
                onFocus?.(event);
            }}
            onMouseEnter={(event) => {
                preload();
                onMouseEnter?.(event);
            }}
            ref={pressRef}
            to={href}
        />
    );
}
