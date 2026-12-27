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
    readonly done: readonly string[];
    readonly earlier: readonly string[];
    readonly ofTurn: readonly string[];
}) {
    return [
        '<haus-summarized>',
        'This conversation was just summarized to make room, partway through your turn. What the summary says you read, found, wrote or did is done, and the work goes on from the point it reached.',
        ...record(cut.done),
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
export function formatCutRequest(messages: readonly string[], done: readonly string[]) {
    return [
        '<haus-cut-request>',
        `${summarized} It cut off the end of what this turn was asked, so you finished without seeing all of it. Here it is word for word. It is not a new request.`,
        ...messages.flatMap(messageBlock),
        '',
        'So far in this turn, oldest first, you did and wrote the following. All of it stands, so doing or writing any of it again would repeat it.',
        ...done.map((line) => `- ${line}`),
        '',
        'What is left is whatever the message asks for beyond that. If that is nothing, say so in a few words.',
        '</haus-cut-request>',
    ].join('\n');
}

function section(lead: string, messages: readonly string[]) {
    return messages.length === 0 ? [] : ['', lead, ...messages.flatMap(messageBlock)];
}

function record(done: readonly string[]) {
    return done.length === 0
        ? []
        : [
              '',
              'The summary ran out of room for its notes on your work, and the log files it names cannot be opened from here. This is the record Haus kept of what this turn has read, run and written so far, oldest first. All of it is done.',
              ...done.map((line) => `- ${line}`),
          ];
}

function messageBlock(message: string) {
    return ['', '<message>', message.trimEnd(), '</message>'];
}
