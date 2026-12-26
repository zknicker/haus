/** What a harness's own summary shortened: the messages that session had received, given back whole. */
export function formatEarlierMessages(messages: readonly string[]) {
    return messages.length === 0
        ? null
        : [
              '<haus-earlier-messages>',
              'This conversation was just summarized to make room, and the summary shortens what people wrote. These are the latest messages you had received, word for word, oldest first. None of them is new. Carry on with the last one if its work is not finished.',
              ...messages.flatMap((message) => ['', '<message>', message.trimEnd(), '</message>']),
              '</haus-earlier-messages>',
          ].join('\n');
}
