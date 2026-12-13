import type { ToolIntentCopy, ToolIntentKind } from './chat-transcript-tool-intent-types.ts';

export const intentCopy: Record<ToolIntentKind, ToolIntentCopy> = {
    automation: {
        active: 'Managing automations',
        completed: 'Managed automations',
        priority: 5,
    },
    browser: {
        active: 'Browsing web',
        completed: 'Browsed web',
        priority: 7,
    },
    calendar: {
        active: 'Checking calendar',
        completed: 'Checked calendar',
        priority: 10,
    },
    code: {
        active: 'Running code',
        completed: 'Ran code',
        priority: 5,
    },
    'code-search': {
        active: 'Searching code',
        completed: 'Searched code',
        priority: 8,
    },
    command: {
        active: 'Running a command',
        completed: 'Ran a command',
        plural: 'Ran {count} commands',
        priority: 4,
    },
    computer: {
        active: 'Using computer',
        completed: 'Used computer',
        priority: 7,
    },
    clarification: {
        active: 'Needs an answer',
        completed: 'Asked a question',
        priority: 11,
    },
    document: {
        active: 'Checking documents',
        completed: 'Checked documents',
        priority: 6,
    },
    'file-edit': {
        active: 'Editing a file',
        completed: 'Edited a file',
        plural: 'Edited {count} files',
        priority: 9,
    },
    'file-list': {
        active: 'Listing files',
        completed: 'Listed files',
        priority: 8,
    },
    'file-read': {
        active: 'Reading a file',
        completed: 'Read a file',
        plural: 'Read {count} files',
        priority: 8,
    },
    home: {
        active: 'Checking Home Assistant',
        completed: 'Checked Home Assistant',
        priority: 7,
    },
    image: {
        active: 'Working with media',
        completed: 'Worked with media',
        priority: 6,
    },
    memory: {
        active: 'Checking memory',
        completed: 'Checked memory',
        priority: 6,
    },
    message: {
        active: 'Sending a message',
        completed: 'Sent a message',
        plural: 'Sent {count} messages',
        priority: 5,
    },
    skill: {
        active: 'Checking skills',
        completed: 'Checked skills',
        priority: 5,
    },
    task: {
        active: 'Updating tasks',
        completed: 'Updated tasks',
        priority: 5,
    },
    thinking: {
        active: 'Thinking',
        completed: 'Thought',
        priority: 1,
    },
    tool: {
        active: 'Using a tool',
        completed: 'Used a tool',
        plural: 'Used {count} tools',
        priority: 1,
    },
    voice: {
        active: 'Generating audio',
        completed: 'Generated audio',
        priority: 6,
    },
    web: {
        active: 'Searching web',
        completed: 'Searched web',
        priority: 8,
    },
    wiki: {
        active: 'Checking wiki',
        completed: 'Checked wiki',
        priority: 6,
    },
    subagent: {
        active: 'Working with agents',
        completed: 'Worked with agents',
        priority: 7,
    },
};

export function activeVerb(kind: ToolIntentKind) {
    return activeVerbByKind[kind];
}

const activeVerbByKind = {
    automation: 'Managing',
    browser: 'Browsing',
    calendar: 'Checking',
    code: 'Running',
    'code-search': 'Searching',
    command: 'Running',
    computer: 'Using',
    clarification: 'Waiting on',
    document: 'Checking',
    'file-edit': 'Editing',
    'file-list': 'Listing',
    'file-read': 'Reading',
    home: 'Checking',
    image: 'Working with',
    memory: 'Checking',
    message: 'Sending',
    skill: 'Checking',
    task: 'Updating',
    thinking: 'Thinking about',
    tool: 'Using',
    voice: 'Generating',
    web: 'Searching',
    wiki: 'Checking',
    subagent: 'Working on',
} satisfies Record<ToolIntentKind, string>;

export function completedVerb(kind: ToolIntentKind) {
    return completedVerbByKind[kind];
}

const completedVerbByKind = {
    automation: 'Managed',
    browser: 'Browsed',
    calendar: 'Checked',
    code: 'Ran',
    'code-search': 'Searched',
    command: 'Ran',
    computer: 'Used',
    clarification: 'Asked',
    document: 'Checked',
    'file-edit': 'Edited',
    'file-list': 'Listed',
    'file-read': 'Read',
    home: 'Checked',
    image: 'Worked with',
    memory: 'Checked',
    message: 'Sent',
    skill: 'Checked',
    task: 'Updated',
    thinking: 'Thought about',
    tool: 'Used',
    voice: 'Generated',
    web: 'Searched',
    wiki: 'Checked',
    subagent: 'Worked on',
} satisfies Record<ToolIntentKind, string>;
export function failedIntentNoun(kind: ToolIntentKind) {
    return failedIntentNounByKind[kind];
}

const failedIntentNounByKind = {
    automation: 'automation',
    browser: 'browser action',
    calendar: 'calendar check',
    code: 'code run',
    'code-search': 'code search',
    command: 'command',
    computer: 'computer action',
    clarification: 'question',
    document: 'document check',
    'file-edit': 'file edit',
    'file-list': 'file listing',
    'file-read': 'file read',
    home: 'Home Assistant action',
    image: 'media action',
    memory: 'memory check',
    message: 'message',
    skill: 'skill check',
    task: 'task update',
    thinking: 'thinking step',
    tool: 'tool',
    voice: 'audio generation',
    web: 'web search',
    wiki: 'wiki check',
    subagent: 'agent task',
} satisfies Record<ToolIntentKind, string>;
