/** What a turn read, ran and wrote. `leftOut` counts the oldest entries that did not fit. */
export interface WorkRecord {
    readonly leftOut: number;
    readonly lines: readonly string[];
}

const summarized =
    'This conversation was just summarized to make room, and the summary shortens what people wrote.';

/** What a harness's own summary shortened before this turn: those messages, given back whole. */
export function formatEarlierMessages(messages: readonly string[]) {
    return messages.length === 0
        ? null
        : [
              '<haus-earlier-messages>',
              `${summarized} These are the ones it shortened, word for word, oldest first. None of them is new. The turns they started have ended.`,
              ...messages.flatMap(messageBlock),
              '</haus-earlier-messages>',
          ].join('\n');
}

/** For a turn that is still running when its harness summarizes: what the summary holds, and what it cut. */
export function formatSummarized(cut: {
    readonly done: WorkRecord | null;
    readonly earlier: readonly string[];
    readonly ofTurn: readonly string[];
}) {
    return [
        '<haus-summarized>',
        'This conversation was just summarized to make room, partway through your turn. What the summary says you read, found, wrote or did is done, and the work goes on from the point it reached.',
        ...lostNotes(cut.done),
        ...section(
            'The summary shortened these messages from earlier turns, so here they are word for word, oldest first. Those turns have ended.',
            cut.earlier
        ),
        ...section(
            'The summary shortened what this turn was asked, so here it is word for word. It is the request you are already partway through, not a new one.',
            cut.ofTurn
        ),
        '</haus-summarized>',
    ].join('\n');
}

/** For a turn that ended on a summary which had cut off what the turn was asked. */
export function formatCutRequest(messages: readonly string[], done: WorkRecord) {
    return [
        '<haus-cut-request>',
        `${summarized} It cut off the end of what this turn was asked, so you finished without seeing all of it. Here it is word for word. It is not a new request.`,
        ...messages.flatMap(messageBlock),
        '',
        'So far in this turn, oldest first, you did and wrote the following. Whatever is not marked failed stands, so doing or writing it again would repeat it.',
        ...recorded(done),
        '',
        'What is left is whatever the message asks for beyond that. If that is nothing, say so in a few words.',
        '</haus-cut-request>',
    ].join('\n');
}

function section(lead: string, messages: readonly string[]) {
    return messages.length === 0 ? [] : ['', lead, ...messages.flatMap(messageBlock)];
}

function lostNotes(done: WorkRecord | null) {
    return done === null
        ? []
        : [
              '',
              'The summary ran out of room for its notes on your work, and the log files it names cannot be opened from here. Haus kept its own record of what this turn read, ran and wrote, oldest first. The work goes on from its end. When you need a detail from a file you read, the few lines that hold it are enough.',
              ...recorded(done),
          ];
}

function recorded({ leftOut, lines }: WorkRecord) {
    return [
        ...(leftOut > 0 ? [`- (${leftOut} earlier entries left out for room)`] : []),
        ...lines.map((line) => `- ${line}`),
    ];
}

function messageBlock(message: string) {
    return ['', '<message>', message.trimEnd(), '</message>'];
}
