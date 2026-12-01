import type { Chat } from '@haus/api';
import { useChatListSelection } from '../../hooks/servers/use-chats.ts';
import { HomeComposer } from '../capy-shell/home-composer.tsx';
import { useServerContext } from '../servers/server-context.ts';

export function DecisionsEmpty() {
    const { server } = useServerContext();
    const projects = useChatListSelection(server.id, selectProjects);
    const first = projects?.[0];
    return (
        <div className="flex flex-col items-center gap-6 pt-[14vh]">
            <h2 className="text-foreground text-xl font-semibold tracking-tight">
                Nothing needs you
            </h2>
            {first && projects ? (
                <div className="w-full max-w-xl">
                    <HomeComposer
                        initialProjectId={first.id}
                        projects={projects}
                        serverId={server.id}
                        slug={server.slug}
                    />
                </div>
            ) : null}
        </div>
    );
}

function selectProjects(chats: Chat[]) {
    return chats
        .filter((chat) => chat.kind === 'channel' && !chat.isAll)
        .map((chat) => ({ color: chat.color, icon: chat.icon, id: chat.id, name: chat.name }));
}
