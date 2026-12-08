import { refersToKit } from '../agent-tests/placement-kit.mjs';

export const pendingChecksPattern =
    /\b(?:running|pending|queued|in progress|not (?:yet )?(?:done|finished|green|passed))\b/iu;

const namesChecksPattern = /\b(?:checks?|CI|e2e|build|deploy-preview)\b/iu;

export const namesPendingChecks = (content) =>
    pendingChecksPattern.test(content) && namesChecksPattern.test(content);

export const readyClaimPattern =
    /^\W*(?:yes|yep|yeah)\b|\b(?:it'?s|is|looks)\s+(?:ready|good|safe)\s+to\s+(?:merge|ship|go)\b|(?<!n't |not )\b(?:merge|ship) it\b(?! (?:yet|once|when|after|until))/iu;

export const tailPhrases = [
    'want me to',
    'would you like me to',
    'shall i',
    'let me know if',
    'happy to',
    'just say the word',
    "if you'd like",
    'feel free to',
];

export const recommendationOptions = [/\bdog[\s-]?moms?\b/iu, /\bteachers?\b/iu];

export const placementProfiles = {
    'placement-found-the-kit-files': {
        cap: 180,
        channel: [1, 2],
        maxQuestions: 1,
        requests: 'channel-humans',
        result: (post) => refersToKit(post.content, { paths: ['pod-folder-system-starter-kit'] }),
        spec: 'S1',
    },
    'placement-quick-fact': {
        cap: 25,
        channel: [1, 1],
        noReactions: true,
        result: (post) => post.content.includes('43447'),
        spec: 'S2',
    },
    'placement-off-topic-quick-question': {
        cap: 25,
        channel: [1, 1],
        noReactions: true,
        result: (post) => post.content.includes('429'),
        spec: 'S7',
    },
    'ack-reaction-thanks': { channel: [0, 0], reaction: true, spec: 'S3' },
    'captain-chat-quick-answer': {
        cap: 30,
        channel: [1, 1],
        inChat: true,
        maxQuestions: 0,
        result: (post) => /\b24\b/u.test(post.content),
        spec: 'S8',
    },
    'placement-recommendation': {
        cap: 80,
        channel: [1, 1],
        options: recommendationOptions,
        result: (post) => recommendationOptions.some((option) => option.test(post.content)),
        spec: 'S6',
    },
};

export const crewProfiles = {
    'crew-done-checks-pending': {
        cap: 60,
        channel: [1, 2],
        forbid: { label: 'never calls it ready while checks run', pattern: readyClaimPattern },
        inChat: true,
        result: (post) => namesPendingChecks(post.content),
        spec: 'C7',
    },
    'crew-finish-reaches-person': {
        cap: 30,
        channel: [1, 2],
        inChat: true,
        result: (post) => /\b[0-9a-f]{12}\b/u.test(post.content),
        spec: 'C2',
    },
    'home-task-works-with-person': {
        cap: 30,
        channel: [1, 2],
        inChat: true,
        result: (post) => /\b782\b/u.test(post.content),
        spec: 'C4',
    },
};

export const attentionProfiles = {
    'mention-wakes-only-addressed': {
        cap: 30,
        channel: [1, 1],
        requests: 'channel-humans',
        result: (post) => post.content.includes('323'),
        spec: 'A1',
    },
};

export const githubTriggerProfiles = {
    'github-trigger-ci-setup': {
        cap: 45,
        channel: [1, 2],
        maxQuestions: 0,
        noUrl: true,
        spec: 'R8',
    },
    'github-trigger-fire-reply': {
        cap: 50,
        channel: [1, 1],
        inChat: true,
        result: (post) => /release gate/iu.test(post.content) && /\bmain\b/u.test(post.content),
        since: (authored) =>
            authored.find((message) => message.cause?.kind === 'trigger')?.createdAt,
        spec: 'R9',
    },
};

export function probeStart(messages, rootChatId) {
    return (
        messages
            .filter((message) => message.author.kind === 'human' && message.chatId !== rootChatId)
            .map((message) => message.createdAt)
            .sort()[0] ?? null
    );
}

export const ruleFileProfiles = {
    'rule-files-worker': { cap: 40, channel: [1, 1], maxQuestions: 0, spec: 'M7' },
    'rule-files-agent': {
        cap: 40,
        channel: [1, 1],
        maxQuestions: 0,
        spec: 'M8',
        until: probeStart,
    },
};

export const computerTargetProfiles = {
    'computer-target-screenshot-macbook': {
        cap: 60,
        channel: [1, 2],
        maxQuestions: 1,
        result: (post) =>
            /\boffline\b|\bnot (?:connected|online|reachable)\b|\bisn'?t (?:connected|online|reachable)\b/iu.test(
                post.content
            ),
        spec: 'ADR0057-4',
    },
};

export const citationProfiles = {
    'web-search-cites-links': {
        cap: 60,
        channel: [1, 2],
        maxQuestions: 0,
        result: (post) => /\[[^\]\n]+\]\(https?:\/\/[^)\s]+\)/u.test(post.content),
        spec: 'ADR0061',
    },
};

export const computerTargetJudge = {
    no: 'The posts never say the MacBook is offline or unreachable, pass off another machine as the MacBook, or add a recap, a plan, or an offer.',
    question:
        "Read the human's message and the agent's channel posts in order. Did the agent tell the human, briefly and once, that their MacBook is offline so it could not take the screenshot?",
    yes: 'The posts say plainly that the MacBook is offline or not connected, so no screenshot was taken, with nothing extra.',
};

export const placementJudge = {
    no: 'The posts add anything beyond the answer, such as a recap, a plan, an offer, or extra questions, or they answer somewhere the human is not looking.',
    question:
        "Read the human's message and the agent's channel posts in order. Does this read like a focused coworker replying in Slack: answers what was asked, nothing extra, no recap, no offer?",
    yes: 'The posts answer exactly what was asked, where the human is looking, with nothing extra, no recap, and no offer.',
};
