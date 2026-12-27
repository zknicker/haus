import { type CrewFinish, formatTaskTarget } from '@haus/api';

const finishGuidance =
    "A Task's chat holds what it did and said: `haus message read --target task:<id> --unread` reads what is new there (a preview above does not mark it read). The person who asked you for the work hears from you, where they asked, when it is done or something needs them; people who talk to a Task in its chat already see its answers there. `haus task send <id>` answers a Task.";

const endingGuidance =
    'A merge or an archive is news for your own picture of the work, such as an Issue it leaves open. The people in that Task already know.';

/** One entry per crew Task whose turn or work ended, then the guidance, as the Captain's turn input. */
export function composeCrewFinishInput(finishes: readonly CrewFinish[]) {
    const ended = finishes.some(
        (finish) => finish.ending === 'merged' || finish.ending === 'archived'
    );
    return [
        `${formatCrewFinishesNotice(finishes.length)}:`,
        ...finishes.flatMap(formatCrewFinishEntry),
        '',
        ended ? `${finishGuidance} ${endingGuidance}` : finishGuidance,
    ].join('\n');
}

export function formatCrewFinishesNotice(total: number) {
    return `${total} crew Task ${total === 1 ? 'update' : 'updates'}`;
}

function formatCrewFinishEntry(finish: CrewFinish) {
    const target = formatTaskTarget(finish.taskShortId);
    const codes = finish.issueCodes.map((code) => ` ${code}`).join('');
    const header = `[Haus crew ${target}${codes} ${endingLabel(finish)}] ${flattened(finish.title)}`;
    if (finish.ending === 'merged' || finish.ending === 'archived') {
        return [header];
    }
    if (finish.reason) {
        return [header, `  work has not begun: ${flattened(finish.reason)}`];
    }
    const preview = finish.latestMessage ? flattened(finish.latestMessage) : '';
    if (!preview) {
        return [header];
    }
    const countNote =
        finish.messageCount && finish.messageCount > 1
            ? ` (${finish.messageCount} messages this turn)`
            : '';
    const ellipsis = finish.latestMessageTruncated ? '…' : '';
    return [
        header,
        `  latest${countNote}: "${preview}${ellipsis}" (preview; still unread, full text: haus message read --target ${target} --unread)`,
    ];
}

function endingLabel(finish: CrewFinish) {
    if (finish.ending === 'merged') {
        return `merged ${finish.pullRequest}`;
    }
    if (finish.ending === 'archived') {
        return finish.by ? `archived by=${finish.by}` : 'archived';
    }
    return finish.ending;
}

function flattened(value: string) {
    return value.replaceAll(/\s+/gu, ' ').trim();
}
