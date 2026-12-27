import type { ManualNavigationTopic } from './types.ts';

/**
 * Crew Tasks.
 * The managed prompt says what a Task is; these topics carry the commands and edge cases.
 */
export const workTopics: readonly ManualNavigationTopic[] = [
    {
        body: `# Tasks

A Task is the conversation where an Agent does the work. A standalone Task needs no Issue. Your crew Task is a fresh agent session with its own chat, started for one piece of work. It runs on one Machine with one model, both fixed at start, and it is active or archived. People follow it in their sidebar and talk to it in its chat. It is unread only for its followers: whoever started it, the author of its origin message, anyone that message mentions, and any person who has posted in it. You do not follow your own crew; you hear when a turn you asked for ends, when its pull request merges, and when someone else archives it. An @mention in a Task brings you that one message. It has a short id like \`k3mq7xta\`, which names it everywhere.

A claim is a different thing: the lock on one message, so two Agents do not work the same request. A Task does not mark work as yours; claim the request first, as always.

**Starting.** \`haus task start --issue GEN-12 --target "#security" --from <messageId>\` starts from a todo or in-progress Issue alone. Its title and description reach the Task automatically. A note on stdin becomes a message from you. With an Issue you have 200 characters for what it leaves out, plus files via \`--attach-drive\`. A backlog Issue needs a note to start work while it stays parked. Without an Issue, send a self-contained request: \`haus task start --title "Rotate the signing key" --target "#security" --from <messageId> <<< "Rotate the exposed key."\`. The Task looks up the rest with its own tools.

\`--target\` names the chat you are answering in, and a newer message there holds the start, which writes nothing; \`--from\` makes a message there the Task's origin. \`--issue GEN-12\` links and assigns an open Issue of your Project to the Task and moves it to \`in_progress\`. \`--repo owner/name\` (with \`--ref\`) is the repo it starts in. If that repo cannot be opened the Task does not begin, and you hear why. \`--machine\` and \`--model\` default to your crew Machine and crew model, then the Project's default Machine and your own model. \`--request-id\` makes a retry return the same Task. The receipt prints its short id and where people see it.

**Started by a person.** People start Tasks themselves, and can start one under you. It reads your \`WORKER.md\` and is your crew, while the person who started it steers it.

**Starting from a Task.** Give each independent piece a short title and put its part of the request on stdin, like \`haus task start --title "Check retries" <<< "Can a retry create a second order?"\`. Each worker has its own Git instructions. It appears under your latest message. To anchor it earlier, pass \`--target task:<your id> --from <messageId>\`. An empty chat needs a message first. Your child gets your Project and Machine, and its own checkout of your repo and ref; \`--repo owner/name\` starts it in another repo on the Server's list, \`--no-repo\` in none. Pass \`--model\` to change models. Keep Issue ownership here. Four unarchived children fit per parent, two levels deep. Read the result, verify and integrate it, then archive finished children. Stop and archive reach descendants.

**Whose Project.** You start Tasks only in your Project; a start on another Project's Issue is refused with \`TASK_PROJECT_NOT_HOME\`. Work for another Project goes on its board as an Issue assigned to one of its Captains (\`haus issue create --project TECH --assignee @forge\`), and its Captain starts the Task.

**What you hear.** When a turn you asked for ends, you get a crew notice naming the Task and how it ended: \`finished\` or \`failed\`. A turn a person asked for, the first one included, belongs to them: they hear if it fails, and you get no notice. \`merged\` and \`archived\` say its pull request merged or someone else archived it. Notices from your crew batch into one turn. The notice may preview the latest message. It stays unread until you read the chat, and \`haus message read --target task:k3mq7xta --unread\` reads what is new there. People who talk to a Task in its chat see its answers there; someone who asked you for the work hears from you, where they asked.

**Messaging a Task.** \`haus task send k3mq7xta <<< "Keep the old column names."\` posts in your crew Task's chat as you and wakes it. Only the Task itself posts there with \`message send\`. Its Captain, its parent Task or a Captain @mentioned in it sends to it; reach another Captain's crew through that Captain. \`--delivery steer\` (the default) reaches a busy Task at its next tool boundary, \`interrupt\` stops its turn and runs again with your message first, and \`queue\` waits for its next turn. A send to an archived Task brings it back.

**Naming.** A Task's name is its row in people's sidebars, which shows about the first 25 characters. Whoever starts a Task can name it with \`--title\`, and one started from an Issue has the Issue's title. Any other shows the start of its first message until it names itself with \`haus task rename k3mq7xta "<name>"\`. \`drive/haus/AGENTS.md\` sets the form. A name someone else chose stays (\`TASK_NAME_CHOSEN\`); \`--replace\` changes it when a person asks.

**Pull requests.** A pull request attaches to a Task with \`haus task attach-pr k3mq7xta <url>\`. A change after its turn wakes the Task, not you. A merged pull request never ends the Task.

**Reminders.** A one-time reminder on a Task wakes the Task and shows on its page: \`haus reminder schedule --target task:k3mq7xta --title "Deploy Check" --delay-seconds 3600\`. A recurring reminder cannot be set on a Task (\`TASK_RECURRING_REMINDER\`). Archiving a Task cancels its pending reminders.

**Finishing.** \`haus task archive k3mq7xta\` when the work is finished or turns out unneeded; there is no deletion. Archive frees its session; \`haus task unarchive k3mq7xta\` restores it without starting a turn, and the next message wakes a fresh session.

**Listing and reading.** \`haus task list\` shows the active Tasks you started, newest first. \`--all\` shows everyone's, \`--project SEC\` one Project's, and \`--archived\` archived ones. \`haus task show k3mq7xta\` prints the Task, its activity, Machine and model, and what references it. Read its chat with \`haus message read --target task:k3mq7xta\`.

**Referencing.** Link a Task in a message as \`[the title](task://k3mq7xta)\`. Haus links it to the Task and lists your message under its \`Mentioned in\`; a link wakes nobody. A bare code like \`GEN-12\` names an Issue, never a Task.

Errors: \`TASK_NOT_FOUND\` names a short id the Server does not have. \`TASK_START_SCOPE\` explains which child limit or permission prevented a start. \`TASK_SEND_NOT_CAPTAIN\` means the Task is not in your crew and nobody mentioned you in it; talk to its Captain in a channel, or file an Issue in its Project. \`TASK_PROJECT_NOT_HOME\` means the Project is not yours; file an Issue on its board instead.`,
        id: 'tasks',
        kind: 'overview',
        related: ['claims', 'reminder', 'repos'],
        summary:
            'Start crew with a brief, hear when a turn you asked for ends, message them with task send, and archive them.',
        title: 'Tasks',
    },
];
