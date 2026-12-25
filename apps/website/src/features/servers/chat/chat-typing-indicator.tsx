import { ChatLoader } from '@heroui-pro/react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import * as React from 'react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { useAgentActivityListener } from '../../../hooks/agents/use-current-agent-activity.tsx';
import { usePanePresence } from '../../../hooks/desktop-panes/pane-presence.ts';
import { useAgentAppearances } from '../../../hooks/members/use-agents.ts';
import { useChatEngagement } from '../../../hooks/servers/use-chat-engagement.ts';
import { springs } from '../../../lib/springs.ts';
import { withHeldEngagements } from './chat-typing-hold.ts';
import {
    admitChatTypingThinking,
    type ChatTypingThinkingLedger,
    chatTypingThinkingFace,
    isEngagedActivity,
    resolveChatTypingFace,
    syncChatTypingThinking,
} from './chat-typing-launch.ts';
import {
    type ChatTypingLauncher,
    ChatTypingLaunches,
    useChatTypingLauncher,
} from './chat-typing-launches.tsx';
import { ChatTypingThoughtBubble, useChatTypingThought } from './chat-typing-thought-bubble.tsx';
import { type ChatTypingThoughts, shownChatTypingThought } from './chat-typing-thought.ts';
import { type ChatTypist, formatChatTypingLabel, resolveChatTypists } from './chat-typing.ts';
import { useChatTypingEnds } from './use-chat-typing-ends.ts';
import { useChatTypingThoughtRecall } from './use-chat-typing-thought-recall.ts';

const maximumAvatars = 3;
const noThoughts: ChatTypingThoughts = { latest: null, live: null };

export function ChatTypingIndicator({
    chatId: ownChatId,
    serverId,
}: {
    chatId: string | undefined;
    serverId: string;
}) {
    const chatId = usePanePresence().shown ? ownChatId : undefined;
    const launcher = useChatTypingLauncher();
    const ends = useChatTypingEnds(serverId, chatId, launcher.launch);
    const engagements = useChatEngagement(serverId, chatId, ends.onEnded);
    const shown = withHeldEngagements(engagements, ends.holds);
    const agents = useAgentAppearances(serverId);
    const typists = shown.length > 0 ? resolveChatTypists(shown, agents) : [];

    const thinking = React.useRef<ChatTypingThinkingLedger>({ launched: new Set() });
    const { launch } = launcher;
    React.useEffect(() => {
        if (chatId && syncChatTypingThinking(thinking.current, chatId, engagements) > 0) {
            launch(chatTypingThinkingFace);
        }
    }, [chatId, engagements, launch]);

    useAgentActivityListener((event) => {
        const face = resolveChatTypingFace(event);
        if (!(face && chatId && event.serverId === serverId)) {
            return;
        }
        if (!isEngagedActivity(engagements, event)) {
            return;
        }
        if (
            face !== chatTypingThinkingFace ||
            admitChatTypingThinking(thinking.current, chatId, event)
        ) {
            launcher.launch(face);
        }
    });

    const thoughts = useChatTypingThought(serverId, chatId, engagements);

    return <ChatTypingStrip launcher={launcher} thoughts={thoughts} typists={typists} />;
}

export function ChatTypingStrip({
    launcher,
    thoughts = noThoughts,
    typists,
}: {
    launcher?: ChatTypingLauncher;
    thoughts?: ChatTypingThoughts;
    typists: readonly ChatTypist[];
}) {
    const reduceMotion = useReducedMotion() === true;
    const ownStripRef = React.useRef<HTMLDivElement | null>(null);
    const stripRef = launcher?.stripRef ?? ownStripRef;
    const label = formatChatTypingLabel(typists.map((typist) => typist.displayName));
    const transition = reduceMotion ? { duration: 0 } : { ...springs.moderate, bounce: 0 };
    const recall = useChatTypingThoughtRecall(label !== null);

    return (
        <div
            aria-live="polite"
            className="text-muted pointer-events-none relative flex h-8 shrink-0 items-center pr-4 pb-2 pl-11 text-sm"
            data-slot="chat-typing"
            ref={stripRef}
        >
            <AnimatePresence initial={false}>
                {label ? (
                    <motion.div
                        animate={{ opacity: 1 }}
                        className="pointer-events-auto flex min-w-0 items-center gap-1.5"
                        data-slot="chat-typing-recall"
                        exit={{ opacity: 0 }}
                        initial={{ opacity: 0 }}
                        key="typing"
                        onPointerEnter={recall.onPointerEnter}
                        onPointerLeave={recall.onPointerLeave}
                        transition={transition}
                    >
                        <span aria-hidden="true" className="flex shrink-0 items-center gap-0.5">
                            {typists.slice(0, maximumAvatars).map((typist) => (
                                <span
                                    className="flex"
                                    data-typist-avatar={typist.agentId}
                                    key={typist.agentId}
                                >
                                    <EntityAvatar
                                        name={typist.displayName}
                                        size={16}
                                        src={typist.avatarUrl}
                                    />
                                </span>
                            ))}
                        </span>
                        <span className="sr-only">{label}</span>
                        <span className="flex shrink-0" ref={launcher?.dotsRef}>
                            <ChatLoader.Dots size="sm" />
                        </span>
                    </motion.div>
                ) : null}
            </AnimatePresence>
            <ChatTypingThoughtBubble
                stripRef={stripRef}
                thought={label ? shownChatTypingThought(thoughts, recall.recalled) : null}
            />
            {launcher ? (
                <ChatTypingLaunches finish={launcher.finish} launches={launcher.launches} />
            ) : null}
        </div>
    );
}
