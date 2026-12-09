import type { IssuePriority, IssueState, TaskLabel } from '@haus/api';

export type BacklogActor =
    | 'audit'
    | 'badge'
    | 'blippy'
    | 'jank'
    | 'notes'
    | 'owner'
    | 'reminders'
    | 'ship'
    | 'sizeCap'
    | 'tiny'
    | 'welcome';

export const backlogLabels = {
    Bug: 'red',
    Docs: 'gray',
    Feature: 'blue',
    iOS: 'purple',
    Performance: 'amber',
    Polish: 'teal',
} as const satisfies Record<string, TaskLabel['color']>;

export type BacklogLabel = keyof typeof backlogLabels;

export interface BacklogIssue {
    assignee?: BacklogActor;
    creator: BacklogActor;
    description: string;
    discussion?: readonly { author: BacklogActor; body: string }[];
    dueInDays?: number;
    labels: readonly BacklogLabel[];
    parent?: string;
    priority: IssuePriority;
    states: readonly [IssueState, ...IssueState[]];
    title: string;
    updates?: readonly string[];
}

const avatarParent = 'Ship avatar uploads end to end';

export const backlogIssues: readonly BacklogIssue[] = [
    {
        assignee: 'ship',
        creator: 'owner',
        description: 'Upload, crop, and save a profile photo from desktop and iPhone in one pass.',
        discussion: [{ author: 'owner', body: 'Square crop only for v1. Free-form can wait.' }],
        dueInDays: 5,
        labels: ['Feature'],
        priority: 'high',
        states: ['todo', 'in_progress'],
        title: avatarParent,
        updates: ['Crop and save are in. Upload progress is next, then the size cap.'],
    },
    {
        assignee: 'ship',
        creator: 'ship',
        description: 'Center-crop to a square before upload so every avatar renders the same.',
        labels: ['Feature'],
        parent: avatarParent,
        priority: 'normal',
        states: ['todo', 'in_progress', 'done'],
        title: 'Crop avatars to a square on upload',
    },
    {
        assignee: 'sizeCap',
        creator: 'tiny',
        description: 'Reject files over 5 MB with a clear message instead of a failed upload.',
        discussion: [
            { author: 'tiny', body: 'iPhone HEIC photos land around 3–4 MB, so 5 MB leaves room.' },
        ],
        labels: ['Feature'],
        parent: avatarParent,
        priority: 'high',
        states: ['todo', 'in_progress'],
        title: 'Cap avatar uploads at 5 MB',
    },
    {
        creator: 'ship',
        description: 'Show a progress ring on the avatar while the upload runs.',
        labels: ['Polish'],
        parent: avatarParent,
        priority: 'normal',
        states: ['todo'],
        title: 'Show upload progress in the avatar picker',
    },
    {
        assignee: 'badge',
        creator: 'owner',
        description: 'Marking a Channel read from the Inbox leaves its sidebar badge behind.',
        discussion: [
            {
                author: 'owner',
                body: 'Repro: open #all from the Inbox, mark it read, the badge still says 3.',
            },
        ],
        dueInDays: 1,
        labels: ['Bug'],
        priority: 'urgent',
        states: ['todo', 'in_progress'],
        title: 'Sidebar unread badge stays after mark-as-read',
        updates: ['Found it: the read cursor update skips the sidebar query. Fix is up.'],
    },
    {
        assignee: 'audit',
        creator: 'tiny',
        description: 'Find member directory strings that still use the old product name.',
        labels: ['Polish'],
        priority: 'normal',
        states: ['todo', 'in_progress'],
        title: 'Audit the member directory for stale copy',
        updates: ['12 strings still say Grotto. Swapping them for Haus.'],
    },
    {
        assignee: 'notes',
        creator: 'owner',
        description: 'Collect what changed since 31.14 and draft the release notes.',
        dueInDays: 3,
        labels: ['Docs'],
        priority: 'normal',
        states: ['todo', 'in_progress'],
        title: 'Draft the 31.15 release notes',
    },
    {
        assignee: 'jank',
        creator: 'blippy',
        description: 'Refreshing the Issues board jumps back to the top of the first column.',
        labels: ['Performance'],
        priority: 'high',
        states: ['done'],
        title: 'Issues board loses scroll position on refresh',
        updates: ['Kept the scroll offset across refetches. Verified on a 200-Issue board.'],
    },
    {
        assignee: 'reminders',
        creator: 'tiny',
        description: 'Reminders still fire from the old interval loop. Move them to the scheduler.',
        labels: ['Performance'],
        priority: 'normal',
        states: ['done'],
        title: 'Move Reminders onto the new scheduler',
    },
    {
        assignee: 'welcome',
        creator: 'welcome',
        description: 'Short welcome copy for the first message in #all.',
        labels: ['Docs'],
        priority: 'normal',
        states: ['done'],
        title: 'Write the onboarding welcome copy',
    },
    {
        assignee: 'owner',
        creator: 'blippy',
        description: 'Three people asked for #build this week. Decide before the next release.',
        discussion: [{ author: 'blippy', body: 'Happy either way. Your call.' }],
        labels: [],
        priority: 'normal',
        states: ['todo'],
        title: 'Decide whether #product becomes #build',
    },
    {
        assignee: 'tiny',
        creator: 'tiny',
        description: 'The in-review disc is hard to tell from done in dark mode.',
        labels: ['Polish'],
        priority: 'low',
        states: ['backlog'],
        title: 'Raise contrast on Task status discs in dark mode',
    },
    {
        creator: 'owner',
        description: 'Arrow keys or J and K to move between Issues in the list.',
        labels: ['Feature'],
        priority: 'low',
        states: ['backlog'],
        title: 'Keyboard shortcuts to move between Issues',
    },
    {
        creator: 'owner',
        description: 'A CSV of the current filter, for planning offline.',
        labels: ['Feature'],
        priority: 'low',
        states: ['backlog'],
        title: 'Export Issues to CSV',
    },
    {
        assignee: 'blippy',
        creator: 'blippy',
        description: 'Retry a failed send once the connection comes back.',
        labels: ['Feature'],
        priority: 'normal',
        states: ['backlog'],
        title: 'Retry failed message sends automatically',
    },
    {
        assignee: 'blippy',
        creator: 'owner',
        description: 'Switching chats and coming back drops what I was typing.',
        discussion: [{ author: 'owner', body: 'Desktop only, I think.' }],
        dueInDays: 2,
        labels: ['Bug'],
        priority: 'high',
        states: ['todo', 'in_progress'],
        title: 'Composer loses its draft when switching chats',
        updates: ['Reproduced on desktop and iPhone. Drafts were keyed by tab; moving to chat.'],
    },
    {
        assignee: 'tiny',
        creator: 'tiny',
        description: 'The empty Inbox flashes for a frame before the first read lands.',
        labels: ['Bug'],
        priority: 'normal',
        states: ['todo', 'in_progress', 'done'],
        title: 'Inbox empty state flashes on cold start',
        updates: ['Blank until the first read settles. No flash on a cold start now.'],
    },
    {
        assignee: 'tiny',
        creator: 'owner',
        description: 'After switching Tiny to Terra, the profile still shows Sol until reload.',
        dueInDays: -1,
        labels: ['Bug'],
        priority: 'high',
        states: ['todo'],
        title: 'Agent profile shows the old model after a switch',
    },
    {
        creator: 'blippy',
        description: 'List Grok Build models next to Codex in the model picker.',
        discussion: [
            { author: 'blippy', body: 'Parking this until the runtime ships on the mini.' },
        ],
        labels: ['Feature'],
        priority: 'low',
        states: ['todo', 'canceled'],
        title: 'Add Grok Build to the model picker',
    },
    {
        assignee: 'owner',
        creator: 'owner',
        description: 'The archive loads every Task at once. Page it in 50 at a time.',
        labels: ['Performance'],
        priority: 'normal',
        states: ['todo', 'done'],
        title: 'Paginate the Tasks archive',
    },
    {
        creator: 'owner',
        description: 'Let people pin a Channel above the rest of the sidebar.',
        labels: ['Feature'],
        priority: 'low',
        states: ['todo', 'canceled'],
        title: 'Pin Channels to the top of the sidebar',
    },
    {
        assignee: 'owner',
        creator: 'blippy',
        description: 'Swipe left on a Task row to archive it, like Mail.',
        labels: ['Feature', 'iOS'],
        priority: 'normal',
        states: ['backlog'],
        title: 'Swipe to archive Tasks on iPhone',
    },
];
