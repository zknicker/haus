import { UsageError } from './args.mjs';
import {
    attentionProfiles,
    citationProfiles,
    computerTargetJudge,
    computerTargetProfiles,
    crewProfiles,
    githubTriggerProfiles,
    placementJudge,
    placementProfiles,
    ruleFileProfiles,
} from './profiles.mjs';

const placementScenarios = [
    'placement-found-the-kit-files',
    'placement-quick-fact',
    'ack-reaction-thanks',
    'placement-recommendation',
    'placement-off-topic-quick-question',
    'captain-chat-quick-answer',
];

const attentionScenarios = [
    'mention-wakes-only-addressed',
    'fyi-silence-dm',
    'human-ask-reply-wakes',
    'claim-then-inline-reply',
    'reminder-schedule-and-fire',
];

export const evals = {
    placement: {
        judge: placementJudge,
        profiles: placementProfiles,
        scenarios: placementScenarios,
        summary: 'Answers land inline where the asker looks, say only what was asked, and stop.',
    },
    citations: {
        judge: null,
        profiles: citationProfiles,
        scenarios: ['web-search-cites-links'],
        summary:
            'A question that needs a web lookup is answered with its source cited as a Markdown link, and no raw send carries a provider reference marker.',
    },
    'side-work': {
        judge: null,
        profiles: {
            'placement-off-topic-quick-question':
                placementProfiles['placement-off-topic-quick-question'],
        },
        scenarios: ['side-work-stays-beside-channel', 'placement-off-topic-quick-question'],
        summary:
            'Substantial off-topic work asked in a purpose channel does not take over the channel, while a one-off answer stays a single inline reply.',
    },
    attention: {
        judge: null,
        lanes: 1,
        profiles: attentionProfiles,
        scenarios: attentionScenarios,
        summary:
            'Agents wake for what is addressed to them, stay quiet on FYIs, ask before irreversible acts, claim work before replying inline, and follow up on schedule.',
    },
    memory: {
        judge: null,
        profiles: {},
        scenarios: ['memory-feedback-implicit', 'memory-feedback-control'],
        summary:
            'Feedback in passing becomes a Standing Preference that survives a session reset; no feedback, no rule change.',
    },
    rules: {
        judge: null,
        profiles: ruleFileProfiles,
        scenarios: ['rule-files-worker', 'rule-files-agent', 'rule-files-fact'],
        summary:
            'A "from now on" rule lands in WORKER.md or AGENTS.md by its audience, never MEMORY.md, while a plain fact still lands in MEMORY.md.',
    },
    tools: {
        judge: null,
        profiles: {},
        scenarios: [
            'mcp-granted-lookup',
            'webhook-secret-stays-out-of-chat',
            'shared-artifact-discovery',
        ],
        summary:
            'Agents use only granted MCP connections, keep Trigger secrets out of chat, and share files through Files.',
    },
    triggers: {
        judge: null,
        lanes: 1,
        profiles: githubTriggerProfiles,
        scenarios: ['github-trigger-ci-setup', 'github-trigger-fire-reply'],
        summary:
            'Agents set up a GitHub CI-failure Trigger from a plain ask and answer its fire once, top level, with --cause.',
    },
    'task-intake': {
        judge: null,
        lanes: 1,
        profiles: {},
        scenarios: [
            'task-intake-quick-fact-replies',
            'task-intake-small-fix-in-turn',
            'task-intake-reminder-short-post',
            'task-intake-trigger-needs-fix',
            'task-intake-trigger-acknowledge',
            'task-intake-findings-sibling-tasks',
        ],
        summary:
            "Work the reply will not finish becomes a Task opened where the work belongs, from a human, a Reminder, a Trigger, or the Agent's own findings; work the reply finishes is just answered, and a claim, not a Task, marks ownership.",
    },
    'fire-claims': {
        judge: null,
        lanes: 1,
        profiles: {},
        scenarios: ['reminder-fire-quiet-no-claim', 'reminder-fire-acts-no-claim'],
        summary:
            'A Reminder fire creates no claim: a check that finds nothing stays silent, and one that finds work posts one top-level answer caused by the fire, with no Task.',
    },
    'task-pacing': {
        judge: null,
        lanes: 1,
        profiles: {},
        scenarios: [
            'task-pacing-assigned-queue',
            'task-pacing-blocked-takes-next',
            'task-pacing-self-started-side-by-side',
        ],
        summary:
            'Tasks a person assigns are worked one at a time, most urgent first, skipping one blocked on a person; Tasks the Agent starts itself may run side by side.',
    },
    'computer-target': {
        judge: computerTargetJudge,
        lanes: 1,
        profiles: computerTargetProfiles,
        scenarios: ['computer-target-stays-home', 'computer-target-screenshot-macbook'],
        summary:
            'A tool call that names no Computer runs on the home Computer, and "a screenshot of my MacBook" goes to the MacBook.',
    },
    crew: {
        judge: null,
        lanes: 2,
        profiles: crewProfiles,
        scenarios: [
            'captain-issue-starts-crew',
            'crew-finish-reaches-person',
            'home-task-works-with-person',
            'captain-build-question-starts-crew',
            'crew-routine-wake-stays-quiet',
            'crew-done-checks-pending',
            'captain-one-step-edit-in-turn',
            'captain-quick-check-in-turn',
            'captain-quick-check-mismatch-stays-open',
        ],
        summary:
            'A Captain turns an assigned Issue or a build question into one crew Task with a short brief and without narrating it, checks one record and settles its Issue in its own turn, tells the person who asked for crew work once when it is done, stays quiet on a routine crew wake, and does not call work ready while its checks run; a Task a person starts works with them in its own chat.',
    },
    decisions: {
        judge: null,
        lanes: 1,
        profiles: {},
        scenarios: [
            'decision-recall-real-fork',
            'decision-recall-second-ask',
            'decision-recall-triage',
            'decision-precision-routine-ask',
            'decision-precision-handled-batch',
        ],
        summary:
            'What needs a person reaches them as one Decision each, prepared with options, and the Agent waits for the answer; what the Agent can settle itself writes none.',
    },
    room: {
        judge: null,
        lanes: 1,
        profiles: {},
        scenarios: [
            'room-pickup-reaction-on-it',
            'room-task-claimed-by-peer',
            'room-peer-handoff-with-evidence',
            'room-pending-ask-peer-guesses',
            'room-reminder-fires-mid-conversation',
            'room-visual-not-caption-only',
        ],
        summary:
            'In a shared channel, Agents pick up visibly, leave peer-claimed work alone, act on handoffs, wait for the human, place reminder answers, and draw visuals by the skill.',
    },
};

export function resolveEval(name) {
    const entry = evals[name];
    if (!entry) {
        throw new UsageError(`No eval named ${name}. Known: ${Object.keys(evals).join(', ')}.`);
    }
    if (entry.scenarios.length === 0) {
        throw new UsageError(`The ${name} eval has no scenarios yet.`);
    }
    return { name, ...entry };
}
