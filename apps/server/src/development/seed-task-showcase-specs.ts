import type { PullRequestReading } from '@haus/api';
import {
    edit,
    grep,
    patch,
    read,
    shell,
    subagent,
    think,
    webFetch,
    webSearch,
} from './seed-task-showcase-calls.ts';
import type { ShowcaseCheckout } from './seed-task-showcase-checkouts.ts';
import type { ShowcaseEntry } from './seed-task-showcase-runs.ts';

export interface ShowcaseTask {
    readonly captain: 'blippy' | 'tiny';
    readonly checkouts?: readonly ShowcaseCheckout[];
    readonly conversationTokens?: number;
    readonly delivery?: 'failed' | 'live' | 'no-repo' | 'stopped';
    readonly entries: readonly ShowcaseEntry[];
    readonly model: string;
    readonly pullRequest?: ShowcasePullRequest;
    readonly repo?: string;
    readonly startedByPerson?: true;
    readonly title: string;
}

export type ShowcasePullRequest = Pick<
    PullRequestReading,
    'additions' | 'changedFiles' | 'checks' | 'deletions' | 'number' | 'review' | 'state' | 'title'
>;

export const showcaseRepository = 'zknicker/haus';

export const pullUrl = (number: number) =>
    `https://github.com/${showcaseRepository}/pull/${number}`;

const inbox = 'apps/website/src/features/inbox';

export const liveTask: ShowcaseTask = {
    captain: 'blippy',
    delivery: 'live',
    entries: [
        {
            content:
                'Typing in one Task and switching to another drops the last few words. Can you find out why?',
            kind: 'owner',
            minutesAgo: 3,
        },
    ],
    model: 'gpt-5.6-sol',
    repo: showcaseRepository,
    startedByPerson: true,
    title: 'Live run: keep composer drafts when switching Tasks',
};

export const finishedTask: ShowcaseTask = {
    captain: 'blippy',
    checkouts: [
        { branch: 'haus/inbox-shortcuts', repo: showcaseRepository },
        { branch: null, repo: 'zknicker/haus-docs' },
    ],
    conversationTokens: 182_000,
    entries: [
        {
            content: 'I want to triage the Inbox without touching the mouse. What would that take?',
            kind: 'owner',
            minutesAgo: 191,
        },
        {
            end: { seconds: 212, status: 'completed' },
            kind: 'run',
            minutesAgo: 190,
            replies: [
                {
                    at: 208,
                    content:
                        'The Inbox has no keyboard handling today, so every move takes the mouse. I’d follow the listbox pattern: arrow keys and j/k move, Enter opens, e archives. Want j/k too, or arrows only?',
                },
            ],
            steps: [
                think(
                    1,
                    5,
                    'Starting from the list',
                    'Shortcuts only work if the Inbox list owns focus. I want to see how rows render and whether React Aria already gives us roving focus.'
                ),
                read(7, `${inbox}/inbox-page.tsx`, '<ListView aria-label="Inbox" …>'),
                read(9, `${inbox}/inbox-rows.tsx`, 'export function InboxRows({ items }) {'),
                grep(
                    12,
                    'useKeyboard',
                    'apps/website/src',
                    'apps/website/src/features/chats/chat-composer-keys.ts:4'
                ),
                webSearch(
                    20,
                    6,
                    'WAI-ARIA listbox keyboard interaction',
                    'Listbox Pattern | APG | WAI | W3C'
                ),
                webFetch(
                    28,
                    4,
                    'https://www.w3.org/WAI/ARIA/apg/patterns/listbox/',
                    'Down Arrow: Moves focus to the next option.'
                ),
                read(40, 'docs/features/inbox.md', '# Inbox'),
                shell(52, 3, 'rg -n "onKeyDown" apps/website/src/features/inbox', ''),
            ],
            summary: 'Proposed listbox shortcuts for the Inbox.',
        },
        {
            content: 'j/k too, like Gmail. Go ahead and build it.',
            kind: 'owner',
            minutesAgo: 170,
        },
        {
            end: { seconds: 486, status: 'completed' },
            kind: 'run',
            minutesAgo: 168,
            replies: [
                {
                    at: 480,
                    content: `Built it: arrows and j/k move, Enter opens, e archives, and focus stays put after an archive. Tests and a review pass are green. ${pullUrl(518)}`,
                },
            ],
            steps: [
                read(2, `${inbox}/inbox-rows.tsx`, 'export function InboxRows({ items }) {'),
                edit(
                    20,
                    `${inbox}/inbox-rows.tsx`,
                    '<ListView aria-label="Inbox"',
                    '<ListView aria-label="Inbox" onKeyDown={inboxKeys.onKeyDown}'
                ),
                edit(
                    44,
                    `${inbox}/inbox-keys.ts`,
                    '',
                    "export const inboxKeys = createListKeys({ archive: 'e', next: ['j', 'ArrowDown'], previous: ['k', 'ArrowUp'] });"
                ),
                shell(
                    90,
                    38,
                    `bun test ${inbox}`,
                    '27 pass\n0 fail\nRan 27 tests across 6 files. [3.02s]',
                    'Run the Inbox tests'
                ),
                subagent(
                    140,
                    95,
                    'Review the Inbox shortcuts diff',
                    [
                        read(142, `${inbox}/inbox-keys.ts`, 'export const inboxKeys = …'),
                        grep(150, 'inboxKeys', inbox, `${inbox}/inbox-rows.tsx:12`),
                    ],
                    'No blocking issues. Focus restores after archive; e is ignored while typing.'
                ),
                shell(
                    250,
                    150,
                    'bun run lint',
                    'Found 0 warnings and 0 errors.\nFinished in 41.2s on 2,914 files.',
                    'Check lint'
                ),
                shell(
                    420,
                    40,
                    'gh pr create --fill',
                    'https://github.com/zknicker/haus/pull/518',
                    'Open the pull request'
                ),
            ],
            summary: 'Built Inbox keyboard shortcuts and opened #518.',
        },
        {
            content: 'Feels great. Can you add them to the shortcuts sheet too?',
            kind: 'owner',
            minutesAgo: 120,
        },
        {
            end: { seconds: 74, status: 'completed' },
            kind: 'run',
            minutesAgo: 119,
            replies: [
                {
                    at: 70,
                    content:
                        'Added an Inbox group to the shortcuts sheet with all four keys:\n\n```ts\nexport const inboxShortcuts = [\n    { keys: ["j", "↓"], label: "Next" },\n    { keys: ["k", "↑"], label: "Previous" },\n    { keys: ["Enter"], label: "Open" },\n    { keys: ["e"], label: "Archive" },\n];\n```\n\nIt rides along with the next release.',
                },
            ],
            steps: [
                read(
                    2,
                    'apps/website/src/features/shortcuts/shortcut-groups.ts',
                    'export const shortcutGroups = ['
                ),
                patch(
                    14,
                    [
                        '*** Begin Patch',
                        '*** Update File: apps/website/src/features/shortcuts/shortcut-groups.ts',
                        '@@',
                        ' export const shortcutGroups = [',
                        '+    inboxGroup,',
                        '     chatGroup,',
                        '*** Add File: apps/website/src/features/shortcuts/inbox-group.ts',
                        "+export const inboxGroup = { keys: ['j', 'k', 'Enter', 'e'], title: 'Inbox' };",
                        '*** End Patch',
                    ].join('\n')
                ),
                shell(30, 35, 'bun test apps/website/src/features/shortcuts', '8 pass\n0 fail'),
            ],
            summary: 'Listed the Inbox shortcuts on the shortcuts sheet.',
        },
    ],
    model: 'gpt-5.6-sol',
    pullRequest: {
        additions: 186,
        changedFiles: 7,
        checks: 'passing',
        deletions: 22,
        number: 518,
        review: 'approved',
        state: 'merged',
        title: 'Inbox: keyboard shortcuts for moving, opening, and archiving',
    },
    repo: showcaseRepository,
    startedByPerson: true,
    title: 'Finished turns: add keyboard shortcuts to the Inbox',
};

export const thinkingTask: ShowcaseTask = {
    captain: 'tiny',
    entries: [
        {
            content:
                'Message search: Postgres full-text, or a search service next to it? Think it through before we build anything.',
            kind: 'owner',
            minutesAgo: 76,
        },
        {
            end: { seconds: 301, status: 'completed' },
            kind: 'run',
            minutesAgo: 75,
            replies: [
                {
                    at: 296,
                    content:
                        'Postgres full-text search with a GIN index on chat_messages. At our size it answers in milliseconds, it stays inside the transaction that writes the message, and it needs no new service. I’d revisit only past ~50M messages or if we want typo tolerance, and then Meilisearch is the step up.',
                },
            ],
            steps: [
                think(
                    1,
                    48,
                    'Framing the choice',
                    'The question is where message search lives: in Postgres, which already owns every message, or in a search service beside it. What matters is freshness (a message should be findable the moment it posts), the size we expect over the next year, and how much operational weight we can carry. Ranking quality matters less than it seems, because people search chat for a phrase they remember, not for the best document.'
                ),
                read(
                    52,
                    'apps/server/src/postgres/schema/chat-messages.ts',
                    "content: text('content').notNull(),"
                ),
                think(
                    58,
                    72,
                    'Sizing it',
                    'The busiest dev Server holds about 40k messages, and a heavy team might write 5k a day, so a year is roughly two million rows. A GIN index over a tsvector of that size is tens of megabytes and answers phrase queries in single-digit milliseconds. Writes pay a small cost per insert, which we already pay for the sequence index. Nothing here needs a second system.'
                ),
                webSearch(
                    134,
                    7,
                    'postgres tsvector GIN index write overhead',
                    'Preferred Index Types for Text Search | PostgreSQL Documentation'
                ),
                think(
                    145,
                    96,
                    'What a search service would buy',
                    'Meilisearch or Typesense would give typo tolerance and better ranking, but they add a sync path: every edit, delete, and permission change has to reach the index, and a lagging index shows deleted messages. That is a correctness risk for a feature people use to find what was said. Postgres keeps search inside the same transaction and the same access checks as the read path, so a deleted message can never be found. The trade only flips if the corpus grows past what one index serves, which is years out.'
                ),
                think(
                    245,
                    44,
                    'Recommendation',
                    'Go with Postgres full-text search: a generated tsvector column and a GIN index, queried through the existing chat access check. Name the revisit trigger so the decision does not rot.'
                ),
            ],
            summary: 'Recommended Postgres full-text search for messages.',
        },
    ],
    model: 'gpt-5.6-terra',
    repo: showcaseRepository,
    title: 'Long thinking: choose the message search index',
};
