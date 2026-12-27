const summarized =
    'This conversation was just summarized to make room, and the summary shortens what people wrote.';

/** What a harness's own summary shortened: the messages that session had received, given back whole. */
export function formatEarlierMessages(messages: readonly string[], turn: 'ended' | 'running') {
    const standing =
        turn === 'running'
            ? 'Carry on with the last one if its work is not finished.'
            : 'The turns they started have ended.';
    return messages.length === 0
        ? null
        : [
              '<haus-earlier-messages>',
              `${summarized} These are the latest messages you had received, word for word, oldest first. None of them is new. ${standing}`,
              ...messages.flatMap(messageBlock),
              '</haus-earlier-messages>',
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

function messageBlock(message: string) {
    return ['', '<message>', message.trimEnd(), '</message>'];
}
