import { type CrewFinish, formatTaskTarget } from '@haus/api';

const finishGuidance =
    "A Task's chat holds what it did and said: `haus message read --target task:<id> --unread` reads what is new there (a preview above does not mark it read). The person who asked you for the work hears from you, where they asked, when it is done or something needs them; people who talk to a Task in its chat already see its answers there. `haus task send <id>` answers a Task.";

/** One entry per crew Task whose turn settled, then the guidance, as the Captain's turn input. */
export function composeCrewFinishInput(finishes: readonly CrewFinish[]) {
    return [
        `${formatCrewFinishesNotice(finishes.length)}:`,
        ...finishes.flatMap(formatCrewFinishEntry),
        '',
        finishGuidance,
    ].join('\n');
}

export function formatCrewFinishesNotice(total: number) {
    return `${total} crew ${total === 1 ? 'Task' : 'Tasks'} ended a turn`;
}

function formatCrewFinishEntry(finish: CrewFinish) {
    const target = formatTaskTarget(finish.taskShortId);
    const header = `[Haus crew ${target}${finish.issueCodes.map((code) => ` ${code}`).join('')} ${finish.ending}] ${flattened(finish.title)}`;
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

function flattened(value: string) {
    return value.replaceAll(/\s+/gu, ' ').trim();
}
